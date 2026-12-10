import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FhemClient } from './client';
import { randomBytes, relaySession } from './relay-crypto';
import { relaySocket } from './relay-socket';

// a stand-in for the browser's WebSocket to the relay, with FHEM's module behind it (the module's side of the session)
class FakeRelay {
	static last: FakeRelay;
	binaryType = '';
	sent: Uint8Array[] = [];
	closed?: number;
	onopen: ((e: unknown) => void) | null = null;
	onmessage: ((e: { data: unknown }) => void) | null = null;
	onclose: ((e: { code: number, reason: string }) => void) | null = null;
	onerror: ((e: unknown) => void) | null = null;
	constructor(readonly url: string, readonly protocols: string[]) {
		FakeRelay.last = this;
	}
	send(data: Uint8Array) {
		this.sent.push(data);
	}
	close(code = 1000) {
		this.closed = code;
	}
	deliver(data: Uint8Array) {
		this.onmessage?.({ data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) });
	}
}

const key = randomBytes(32);
const flush = () => new Promise((r) => setTimeout(r, 0));
const text = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);

/** connects a relay socket and plays FHEM's module: nonce, session, the connect answer */
async function connect(answer: string, url = 'ws://relay?XHR=1&inform=type=status;filter=.*;fmt=JSON&timestamp=1') {
	const ends: [number, string][] = [];
	const socket = relaySocket({ url: 'wss://relay.test', instance: 'fninstance0001', key, token: async () => 'tok.en.x', onEnd: (c, r) => ends.push([c, r]) }, url, FakeRelay as never, 1000);
	const events: string[] = [];
	socket.onopen = () => events.push('open');
	socket.onmessage = (e) => events.push(`msg:${e.data}`);
	socket.onclose = (e) => events.push(`close:${(e as { code: number }).code}`);
	await flush();
	const relay = FakeRelay.last;
	relay.onopen?.({});
	const appNonce = relay.sent[0]!;
	const fhemNonce = randomBytes(16);
	const fhem = relaySession(key, appNonce, fhemNonce, 'fhem');
	relay.deliver(fhemNonce);
	const request = JSON.parse(text(fhem.unseal(relay.sent[1]!))!);
	relay.deliver(fhem.seal(answer));
	return { socket, relay, fhem, request, events, ends };
}

describe('relay socket', () => {
	beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true }));
	afterEach(() => vi.useRealTimers());

	it('connects with the subprotocols, sends the nonce and the connect request, opens on FHEMWEB\'s ok', async () => {
		const { relay, request, events } = await connect('{"ok":1}', 'ws://al%C3%BCce:p%3Bw@relay?XHR=1&inform=type=status;filter=.*;fmt=JSON&timestamp=1');
		expect(relay.url).toBe('wss://relay.test/v1/app/fninstance0001');
		expect(relay.protocols).toEqual(['fhemnative.v1', 'fhemnative.auth.tok.en.x']);
		expect(relay.binaryType).toBe('arraybuffer');
		expect(relay.sent[0]!.length).toBe(16);
		expect(request.path).toBe('?XHR=1&inform=type=status;filter=.*;fmt=JSON&timestamp=1');
		expect(atob(request.auth.slice(6))).toBe(String.fromCharCode(...new TextEncoder().encode('alüce:p;w')));
		expect(events).toEqual(['open']);
	});

	it('passes messages both ways, sealed, and skips heartbeats', async () => {
		const { socket, relay, fhem, events } = await connect('{"ok":1}');
		socket.send('jsonlist2 lamp');
		expect(text(fhem.unseal(relay.sent.at(-1)!))).toBe('jsonlist2 lamp');
		relay.deliver(fhem.seal(''));
		relay.deliver(fhem.seal('["lamp","on","on"]'));
		expect(events).toEqual(['open', 'msg:["lamp","on","on"]']);
	});

	it('sends heartbeats and closes when FHEM stays silent', async () => {
		const { relay, fhem, events, ends } = await connect('{"ok":1}');
		const before = relay.sent.length;
		await vi.advanceTimersByTimeAsync(1000);
		expect(text(fhem.unseal(relay.sent[before]!))).toBe('');
		await vi.advanceTimersByTimeAsync(3000);
		expect(events.at(-1)).toBe('close:4408');
		expect(ends[0]![0]).toBe(4408);
	});

	it('reports FHEMWEB\'s refusal and closes', async () => {
		const { events, ends } = await connect('{"error":"HTTP 401","status":401}');
		expect(events).toEqual(['close:4500']);
		expect(ends).toEqual([[4500, 'HTTP 401']]);
	});

	it('closes on a frame that does not open, and stays closed', async () => {
		const { relay, fhem, events } = await connect('{"ok":1}');
		const bad = fhem.seal('x');
		bad[bad.length - 1]! ^= 1;
		relay.deliver(bad);
		relay.deliver(fhem.seal('later'));
		expect(events).toEqual(['open', 'close:4400']);
		expect(relay.closed).toBe(1000);
	});

	it('hands on the relay\'s close code', async () => {
		const { relay, events, ends } = await connect('{"ok":1}');
		relay.onclose?.({ code: 4402, reason: 'no FhemNative Plus' });
		expect(events.at(-1)).toBe('close:4402');
		expect(ends).toEqual([[4402, 'no FhemNative Plus']]);
	});

	it('does not connect without a token', async () => {
		const ends: [number, string][] = [];
		const socket = relaySocket({ url: 'wss://relay.test', instance: 'fninstance0001', key, token: async () => null, onEnd: (c, r) => ends.push([c, r]) }, 'ws://relay?XHR=1', FakeRelay as never);
		let closed = 0;
		socket.onclose = (e) => (closed = (e as { code: number }).code);
		await flush();
		expect(closed).toBe(4401);
	});
});

describe('evaluate', () => {
	it('sends a tagged Perl expression and resolves with its answer only', async () => {
		const sockets: { sent: string[], onopen: (() => void) | null, onmessage: ((e: { data: string }) => void) | null }[] = [];
		const client = new FhemClient({
			profiles: [{ IP: 'fhem', PORT: '8083', WSS: false, type: 'fhemweb', basicAuth: false, USER: '', PASSW: '' }],
			socket: () => {
				const s = { sent: [] as string[], onopen: null, onmessage: null, onclose: null, onerror: null, send(d: string) { s.sent.push(d); }, close() {} };
				sockets.push(s as never);
				return s as never;
			},
		});
		client.connect();
		sockets[0]!.onopen!();
		const answer = client.evaluate('ReadingsVal("x","state","");1');
		expect(sockets[0]!.sent.at(-1)).toBe('{ "fnanswer1:" . (ReadingsVal("x","state","");;1) }');
		sockets[0]!.onmessage!({ data: '["an other reply"]\n["fnanswer1:connected"]\n' });
		expect(await answer).toBe('connected');
		const silent = client.evaluate('1', 50);
		expect(await silent).toBeNull();
		client.disconnect();
		expect(await client.evaluate('1')).toBeNull();
	});
});
