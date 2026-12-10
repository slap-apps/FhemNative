import type { SocketLike } from './client';
import { randomBytes, relaySession } from './relay-crypto';

/** Where and how to reach one FHEM through FhemNative's relay (FhemNative Plus). */
export interface RelayTarget {
	/** the relay, e.g. wss://relay.fhemnative.de */
	url: string;
	/** the FHEM instance (its relay module's define) */
	instance: string;
	/** the end-to-end key the module made at pairing (32 bytes) */
	key: Uint8Array;
	/** the signed-in user's Supabase access token, fresh; null when signed out */
	token: () => Promise<string | null>;
	/**
	 * Why it ended, for the user: the relay's close code (4402 no Plus, 4404 FHEM offline, 4401 sign in again, …) or
	 * 4500 with FHEMWEB's answer when it refused the connection (e.g. 'HTTP 401': its login is needed).
	 */
	onEnd?: (code: number, reason: string) => void;
}

type WebSocketClass = new (url: string, protocols?: string | string[]) => WebSocket;

const HEARTBEAT = 15_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** `Basic …` for the profile's login, as FHEMWEB expects it (UTF-8) */
function basic(user: string, password: string) {
	const bytes = encoder.encode(`${user}:${password}`);
	return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

/**
 * A socket to FHEMWEB through FhemNative's relay, for FhemClient like a websocket to FHEMWEB: `fhemUrl` is what
 * FhemClient would open directly; its query (XHR, inform) and login go to FHEM's relay module, which opens that
 * websocket on FHEM's machine. Everything is sealed end to end (relay-crypto.ts): the relay only passes bytes on.
 *
 * The handshake: the app's nonce, FHEM's nonce back, then the connect request; `onopen` once FHEMWEB accepted. Both
 * sides send a heartbeat (an empty frame) every 15 s; three missed ones from FHEM close it, as does any frame that
 * doesn't open (the session refuses everything after one).
 */
export function relaySocket(target: RelayTarget, fhemUrl: string, Socket: WebSocketClass = WebSocket, heartbeat = HEARTBEAT): SocketLike {
	const direct = new URL(fhemUrl);
	const request = JSON.stringify({
		path: direct.search,
		...(direct.username && { auth: basic(decodeURIComponent(direct.username), decodeURIComponent(direct.password)) }),
	});
	const appNonce = randomBytes(16);
	let ws: WebSocket | null = null;
	let session: ReturnType<typeof relaySession> | null = null;
	let state: 'starting' | 'nonce' | 'connect' | 'open' | 'closed' = 'starting';
	let beat: ReturnType<typeof setInterval> | undefined;
	let watch: ReturnType<typeof setTimeout> | undefined;

	const socket: SocketLike = {
		onopen: null,
		onmessage: null,
		onclose: null,
		onerror: null,
		send(data: string) {
			if (state === 'open') ws!.send(session!.seal(data));
		},
		close() {
			end();
			ws?.close(1000);
		},
	};

	function end() {
		state = 'closed';
		clearInterval(beat);
		clearTimeout(watch);
		if (ws) ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
	}
	function fail(code: number, reason: string) {
		if (state === 'closed') return;
		end();
		try {
			ws?.close(1000);
		} catch {
			// not open yet
		}
		target.onEnd?.(code, reason);
		socket.onclose?.({ code, reason });
	}
	function alive() {
		clearTimeout(watch);
		watch = setTimeout(() => fail(4408, 'FHEM stopped answering'), 3 * heartbeat);
	}

	function receive(data: Uint8Array) {
		alive();
		if (state === 'nonce') {
			if (data.length !== 16) return fail(4400, 'bad answer from the relay');
			session = relaySession(target.key, appNonce, data, 'app');
			state = 'connect';
			ws!.send(session.seal(request));
			beat = setInterval(() => ws?.send(session!.seal('')), heartbeat);
			return;
		}
		const plain = session?.unseal(data);
		if (!plain) return fail(4400, 'a frame did not open: wrong key, or changed on the way');
		if (!plain.length) return;
		const text = decoder.decode(plain);
		if (state === 'connect') {
			let answer: { ok?: unknown, error?: unknown } | null = null;
			try {
				answer = JSON.parse(text);
			} catch {
				// not an answer
			}
			if (!answer?.ok) return fail(4500, String(answer?.error ?? 'no answer from FHEMWEB'));
			state = 'open';
			return socket.onopen?.({});
		}
		socket.onmessage?.({ data: text });
	}

	void (async () => {
		const token = await target.token().catch(() => null);
		// closed while the token was fetched
		if ((state as string) === 'closed') return;
		if (!token) return fail(4401, 'not signed in');
		ws = new Socket(`${target.url}/v1/app/${target.instance}`, ['fhemnative.v1', `fhemnative.auth.${token}`]);
		ws.binaryType = 'arraybuffer';
		ws.onopen = () => {
			state = 'nonce';
			alive();
			ws!.send(appNonce);
		};
		ws.onmessage = (event) => {
			if (event.data instanceof ArrayBuffer) receive(new Uint8Array(event.data));
		};
		// a refused upgrade (401, 402, 404) reaches the browser only as 1006: the relay's own codes come with a close
		ws.onclose = (event) => fail(event.code, event.reason || (event.code === 1006 ? 'relay refused or unreachable' : 'closed'));
	})();
	return socket;
}
