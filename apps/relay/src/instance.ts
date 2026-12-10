import { DurableObject } from 'cloudflare:workers';
import { isPushService, sendPush, base64url } from './push';
import { dropPushSubscription, hasPlus, instanceOf, pushSubscriptions, touchInstance, type Env } from './supabase';

/**
 * One FHEM instance: its module's socket and the apps connected to it, passing on bytes it can't read (both ends
 * encrypt, see 98_FhemNativeRelay.pm and relay-crypto.ts). Websocket hibernation: an idle FHEM link costs nothing; what
 * a socket needs to remember is in its attachment.
 *
 * FHEM's socket speaks the module's protocol (type, channel u32, payload; HELLO first, nothing is sent to it before).
 * An app's socket is its channel: the relay numbers it and adds the header, so an app only ever reaches its own
 * channel. The app sends its 16-byte nonce first and gets FHEM's back, then sealed frames both ways.
 *
 * Every hour (alarm) the owner's Plus, the instance, the module's secret and the apps' tokens are checked again, and
 * whatever no longer holds is closed. Close codes for the app: 4000 closed by FHEM, 4401 sign in again or paired
 * again, 4402 no Plus, 4404 FHEM offline, 4429 limits, 4504 FHEM didn't answer.
 */

type Fhem = { role: 'fhem', owner: string, secret: string, hello: boolean };
type App = { role: 'app', owner: string, ch: number, exp: number, state: 'hello' | 'waiting' | 'open' };

const OP = { open: 1, data: 2, close: 3, push: 4, hello: 5, pushto: 6 } as const;
const MAX_APPS = 16;                    // as the module
const MAX_MESSAGE = 8 * 1024 * 1024;    // as the module
const DAILY_BYTES = 2 * 1024 ** 3;      // per instance and UTC day, both directions: the relay is no general tunnel
const PUSH_PER_HOUR = 60;
const MAX_PUSH = 2048;                  // sealed bytes; with base64 and JSON well within Web Push's 4 kB

const header = (type: number, channel: number, payload: Uint8Array = new Uint8Array()) => {
	const out = new Uint8Array(5 + payload.length);
	out[0] = type;
	new DataView(out.buffer).setUint32(1, channel);
	out.set(payload, 5);
	return out;
};

// a socket may already be closing (several close at once in the check): sending or closing it again throws; skip it
function send(ws: WebSocket | undefined, data: Uint8Array) {
	try {
		ws?.send(data);
	} catch {
		// closing
	}
}
function close(ws: WebSocket | undefined, code: number, reason: string) {
	try {
		ws?.close(code, reason);
	} catch {
		// closed already
	}
}

export class Instance extends DurableObject<Env> {
	// shortcut: push rate in memory, it starts over when the object sleeps; fine for a per-hour cap
	private pushes: number[] = [];
	private usage?: { day: string, bytes: number };
	private usageSaved = 0;
	private get checkEvery() {
		return (Number(this.env.RECHECK_SECONDS) || 3600) * 1000;
	}

	override async fetch(request: Request) {
		const role = request.headers.get('x-relay-role');
		const owner = request.headers.get('x-relay-owner') ?? '';
		const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
		if (!(await this.ctx.storage.get('instance'))) await this.ctx.storage.put('instance', request.headers.get('x-relay-instance'));

		if (role === 'fhem') {
			// one module per instance: a new one (restarted FHEM, restored backup) replaces the old
			for (const old of this.ctx.getWebSockets('fhem')) close(old, 4409, 'replaced');
			this.ctx.acceptWebSocket(server, ['fhem']);
			server.serializeAttachment({ role, owner, secret: request.headers.get('x-relay-secret') ?? '', hello: false } satisfies Fhem);
		} else {
			const refused = !this.fhem() ? [4404, 'FHEM offline'] as const
				: this.ctx.getWebSockets('app').length >= MAX_APPS ? [4429, 'too many apps'] as const
				: (await this.used()) > DAILY_BYTES ? [4429, 'daily limit'] as const
				: null;
			if (refused) {
				server.accept();
				server.close(refused[0], refused[1]);
			} else {
				const ch = ((((await this.ctx.storage.get<number>('channel')) ?? 0) + 1) % 0xffffffff) || 1;
				await this.ctx.storage.put('channel', ch);
				this.ctx.acceptWebSocket(server, ['app', `ch:${ch}`]);
				server.serializeAttachment({ role: 'app', owner, ch, exp: Number(request.headers.get('x-relay-exp')) || 0, state: 'hello' } satisfies App);
			}
		}
		if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + this.checkEvery);
		return new Response(null, { status: 101, webSocket: client, headers: role === 'app' ? { 'sec-websocket-protocol': 'fhemnative.v1' } : {} });
	}

	/** the module's socket, once it said HELLO */
	private fhem() {
		return this.ctx.getWebSockets('fhem').find((ws) => (ws.deserializeAttachment() as Fhem | null)?.hello);
	}

	override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
		if (typeof message === 'string') return close(ws, 1003, 'binary only');
		const data = new Uint8Array(message);
		if (data.length > MAX_MESSAGE) return close(ws, 1009, 'too big');
		if (!(await this.count(data.length))) return;
		const who = ws.deserializeAttachment() as Fhem | App;
		return who.role === 'fhem' ? this.fromFhem(ws, who, data) : this.fromApp(ws, who, data);
	}

	private fromFhem(ws: WebSocket, fhem: Fhem, data: Uint8Array) {
		if (data.length < 5) return close(ws, 1002, 'bad message');
		const type = data[0]!, channel = new DataView(data.buffer, data.byteOffset).getUint32(1), payload = data.subarray(5);
		if (!fhem.hello) {
			if (type !== OP.hello) return close(ws, 1002, 'hello first');
			ws.serializeAttachment({ ...fhem, hello: true });
			return;
		}
		if (type === OP.push) return this.ctx.waitUntil(this.push(fhem.owner, payload));
		// to some devices: n, then n subscription ids (16 bytes each), then the sealed message
		if (type === OP.pushto) {
			const n = payload[0] ?? 0;
			if (!n || payload.length <= 1 + 16 * n) return;
			const ids = Array.from({ length: n }, (_, i) => {
				const hex = [...payload.subarray(1 + 16 * i, 17 + 16 * i)].map((b) => b.toString(16).padStart(2, '0')).join('');
				return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
			});
			return this.ctx.waitUntil(this.push(fhem.owner, payload.subarray(1 + 16 * n), ids));
		}
		const app = this.ctx.getWebSockets(`ch:${channel}`)[0];
		if (!app) return;
		const state = (app.deserializeAttachment() as App).state;
		if (type === OP.open && state === 'waiting' && payload.length === 16) {
			app.serializeAttachment({ ...(app.deserializeAttachment() as App), state: 'open' });
			send(app, payload);
		} else if (type === OP.data && state === 'open') {
			send(app, payload);
		} else if (type === OP.close) {
			close(app, 4000, 'closed by FHEM');
		}
	}

	private fromApp(ws: WebSocket, app: App, data: Uint8Array) {
		const fhem = this.fhem();
		if (!fhem) return close(ws, 4404, 'FHEM offline');
		if (app.state === 'hello') {
			if (data.length !== 16) return close(ws, 1002, 'nonce first');
			ws.serializeAttachment({ ...app, state: 'waiting' });
			send(fhem, header(OP.open, app.ch, data));
			// FHEM answers at once, or the app goes (the timer keeps the object awake those seconds)
			setTimeout(() => {
				const late = this.ctx.getWebSockets(`ch:${app.ch}`)[0];
				if ((late?.deserializeAttachment() as App | undefined)?.state === 'waiting') close(late!, 4504, 'FHEM did not answer');
			}, 10_000);
			return;
		}
		if (app.state !== 'open') return close(ws, 1002, 'wait for FHEM');
		send(fhem, header(OP.data, app.ch, data));
	}

	override webSocketClose(ws: WebSocket, code: number) {
		const who = ws.deserializeAttachment() as Fhem | App | null;
		if (who?.role === 'app') send(this.fhem(), header(OP.close, who.ch));
		// the module's channels went with its connection
		if (who?.role === 'fhem' && who.hello) for (const app of this.ctx.getWebSockets('app')) close(app, 4404, 'FHEM offline');
		// 1005 and 1006 can't be sent back
		close(ws, code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000, '');
	}

	override webSocketError(ws: WebSocket) {
		this.webSocketClose(ws, 1011);
	}

	override async alarm() {
		const sockets = this.ctx.getWebSockets();
		if (!sockets.length) return;
		const id = await this.ctx.storage.get<string>('instance');
		const owners = new Set(sockets.map((ws) => (ws.deserializeAttachment() as Fhem | App | null)?.owner).filter((o): o is string => !!o));
		try {
			const instance = id ? await instanceOf(this.env, id) : null;
			const plus = new Map(await Promise.all([...owners].map(async (o) => [o, await hasPlus(this.env, o)] as const)));
			for (const ws of sockets) {
				const who = ws.deserializeAttachment() as Fhem | App | null;
				if (!who) continue;
				if (!plus.get(who.owner)) close(ws, 4402, 'no FhemNative Plus');
				else if (!instance || instance.owner !== who.owner) close(ws, 4401, 'instance gone');
				else if (who.role === 'fhem' && instance.secret_hash !== who.secret) close(ws, 4401, 'paired again');
				else if (who.role === 'app' && who.exp * 1000 < Date.now()) close(ws, 4401, 'sign in again');
			}
			// the module still connected: the instance is in use
			if (id && instance && this.fhem()) await touchInstance(this.env, id);
		} catch (error) {
			// the backend didn't answer: keep everything, check again next time
			console.error('relay: check failed', String(error));
		}
		if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + this.checkEvery);
	}

	// ---- limits ----------------------------------------------------------------------------------------------------

	private async used() {
		const day = new Date().toISOString().slice(0, 10);
		this.usage ??= (await this.ctx.storage.get<{ day: string, bytes: number }>('usage')) ?? { day, bytes: 0 };
		if (this.usage.day !== day) this.usage = { day, bytes: 0 };
		return this.usage.bytes;
	}

	/** counts the bytes; false once the day's limit is reached (everything is closed then) */
	private async count(bytes: number) {
		await this.used();
		this.usage!.bytes += bytes;
		// saved at most once a minute: a storage write per message would cost more than the relaying
		const over = this.usage!.bytes > DAILY_BYTES;
		if (over || Date.now() - this.usageSaved > 60_000) {
			this.usageSaved = Date.now();
			await this.ctx.storage.put('usage', this.usage);
		}
		if (over) for (const ws of this.ctx.getWebSockets()) close(ws, 4429, 'daily limit');
		return !over;
	}

	/** to the owner's subscriptions, or only those of `to` (their ids) */
	private async push(owner: string, sealed: Uint8Array, to?: string[]) {
		const now = Date.now();
		this.pushes = this.pushes.filter((t) => t > now - 3600_000);
		if (sealed.length > MAX_PUSH || this.pushes.length >= PUSH_PER_HOUR || !this.env.VAPID_PRIVATE_KEY) return;
		this.pushes.push(now);
		const instance = await this.ctx.storage.get<string>('instance');
		const payload = new TextEncoder().encode(JSON.stringify({ instance, message: base64url.encode(sealed) }));
		const keys = { publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY, subject: this.env.VAPID_SUBJECT };
		try {
			const subscriptions = (await pushSubscriptions(this.env, owner)).filter((s) => !to || to.includes(s.id));
			await Promise.all(subscriptions.filter((s) => isPushService(s.endpoint) || this.env.PUSH_ANY_HOST === '1').map(async (s) => {
				const status = await sendPush(s, payload, keys);
				if (status === 404 || status === 410) await dropPushSubscription(this.env, s.id);
			}));
		} catch (error) {
			console.error('relay: push failed', String(error));
		}
	}
}
