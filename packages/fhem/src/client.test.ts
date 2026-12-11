import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FhemClient, type SocketLike, testConnection } from './client';
import { createDemoSocket, demoProfile } from './demo';
import { parseSharedConfig, writeSharedConfig } from './shared-config';
import type { ConnectionProfile, FhemDevice } from './types';

class FakeSocket implements SocketLike {
	sent: string[] = [];
	closed = false;
	onopen: SocketLike['onopen'] = null;
	onmessage: SocketLike['onmessage'] = null;
	onclose: SocketLike['onclose'] = null;
	onerror: SocketLike['onerror'] = null;
	constructor(
		readonly url: string,
		readonly protocol?: string,
	) {}
	send(data: string) {
		this.sent.push(data);
	}
	close() {
		this.closed = true;
	}
	open() {
		this.onopen?.({});
	}
	receive(data: string) {
		this.onmessage?.({ data });
	}
	fail() {
		this.onerror?.({});
	}
}

const home: ConnectionProfile = { IP: '192.168.0.10', PORT: '8083', WSS: false, type: 'fhemweb', basicAuth: false, USER: '', PASSW: '' };
const away: ConnectionProfile = { ...home, IP: 'fhem.example.org', PORT: '', WSS: true, type: 'websocket' };

function setup(profiles: ConnectionProfile[]) {
	const sockets: FakeSocket[] = [];
	const log: string[] = [];
	const client = new FhemClient({
		profiles,
		socket: (url, protocol) => {
			const socket = new FakeSocket(url, protocol);
			sockets.push(socket);
			return socket;
		},
		onLog: (level, message) => log.push(`${level}: ${message}`),
	});
	return { client, sockets, log, last: () => sockets[sockets.length - 1]! };
}

/** FHEMWEB's answer to `jsonlist2 <arg>`: one JSON line holding the output as a string */
function jsonlist(arg: string, devices: Array<{ name: string; readings: Record<string, string> }>) {
	const Results = devices.map((d) => ({
		Name: d.name,
		Internals: { NR: '1' },
		Readings: Object.fromEntries(Object.entries(d.readings).map(([k, v]) => [k, { Value: v, Time: '2026-12-08 09:00:00' }])),
		Attributes: {},
	}));
	return JSON.stringify([JSON.stringify({ Arg: `jsonlist2 ${arg}`, Results, totalResultsReturned: Results.length })]) + '\n';
}

describe('FhemClient with FHEMWEB', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('asks for devices requested together in one jsonlist2 and answers missing ones with null', async () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		expect(client.status).toBe('connected');

		const lamp = client.getDevice('Lamp');
		const heater = client.getDevice('Heater', 'temperature');
		await vi.advanceTimersByTimeAsync(50);
		expect(last().sent).toEqual(['jsonlist2 (Lamp|Heater)']);

		last().receive(jsonlist('(Lamp|Heater)', [{ name: 'Lamp', readings: { state: 'on', level: '42' } }]));
		expect((await lamp)?.readings.level?.Value).toBe(42);
		expect(await heater).toBeNull();

		// known now: no second request
		expect(await client.getDevice('Lamp', 'state')).toBe(client.devices.get('Lamp'));
		await vi.advanceTimersByTimeAsync(50);
		expect(last().sent).toHaveLength(1);
	});

	it('passes changes to listeners, the state line as state reading', async () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		const lamp = client.getDevice('Lamp');
		await vi.advanceTimersByTimeAsync(50);
		last().receive(jsonlist('Lamp', [{ name: 'Lamp', readings: { state: 'on', level: '42' } }]));
		await lamp;

		const seen: FhemDevice[] = [];
		client.listen('component-1', 'Lamp', (device) => seen.push(structuredClone(device)));
		last().receive(
			[
				['Lamp', 'off', '<div/>'],
				['Lamp-level', '10', '10'],
				['Lamp-level-ts', '2026-12-08 10:00:00', ''],
			]
				.map((l) => JSON.stringify(l))
				.join('\n'),
		);
		expect(seen).toHaveLength(1);
		expect(seen[0]!.readings.state?.Value).toBe('off');
		expect(seen[0]!.readings.level).toEqual({ Value: 10, Time: '2026-12-08 10:00:00' });

		client.unlisten('component-1');
		last().receive(JSON.stringify(['Lamp-level', '11', '11']));
		expect(seen).toHaveLength(1);
	});

	it('adds no state reading for a device that has none', async () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		const tv = client.getDevice('TV');
		await vi.advanceTimersByTimeAsync(50);
		last().receive(jsonlist('TV', [{ name: 'TV', readings: { power: 'on' } }]));
		await tv;
		last().receive([['TV', 'standby', '<div/>'], ['TV-power', 'standby', 'standby']].map((l) => JSON.stringify(l)).join('\n'));
		expect(Object.keys(client.devices.get('TV')!.readings)).toEqual(['power']);
		expect(client.devices.get('TV')!.readings.power?.Value).toBe('standby');
	});

	it('escapes semicolons in values, but not in raw commands', () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		client.set('Lamp', 'text a;b');
		client.setReading('Lamp', 'note', 'x;y');
		client.command('set A on; set B off');
		expect(last().sent).toEqual(['set Lamp text a;;b', 'setReading Lamp note x;;y', 'set A on; set B off']);
	});

	it('sends nothing while not connected', () => {
		const { client, log } = setup([home]);
		expect(client.set('Lamp', 'on')).toBe(false);
		expect(log).toContain('warn: Not connected to FHEM, command not sent');
	});

	it('asks for devices requested before the connection once it is open', async () => {
		const { client, last } = setup([home]);
		client.connect();
		const lamp = client.getDevice('Lamp');
		await vi.advanceTimersByTimeAsync(50);
		expect(last().sent).toEqual([]);
		last().open();
		expect(last().sent).toEqual(['jsonlist2 Lamp']);
		last().receive(jsonlist('Lamp', [{ name: 'Lamp', readings: {} }]));
		expect(await lamp).not.toBeNull();
	});

	it('answers null when FHEM does not answer in time', async () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		const lamp = client.getDevice('Lamp');
		await vi.advanceTimersByTimeAsync(50 + 5_000);
		expect(await lamp).toBeNull();
	});
});

describe('listDevices', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('lists every device with FHEMWEB in one answer, without keeping or subscribing them', async () => {
		const { client, last } = setup([home]);
		expect(await client.listDevices()).toEqual([]); // not connected
		client.connect();
		last().open();
		const listing = client.listDevices();
		expect(client.listDevices()).toBe(listing);
		expect(last().sent).toEqual(['jsonlist2 .*']);
		last().receive(jsonlist('.*', [{ name: 'Lamp', readings: { state: 'on' } }, { name: 'Heater', readings: {} }]));
		expect((await listing).map((d) => d.device)).toEqual(['Lamp', 'Heater']);
		expect(client.devices.size).toBe(0);
	});

	it('collects the websocket module\'s list entries and gives what arrived on timeout', async () => {
		const { client, last } = setup([away]);
		client.connect();
		last().open();
		const entry = (name: string, index: number) => JSON.stringify({ type: 'listentry', payload: { arg: '.*', name, index, num: 2, internals: { TYPE: 'dummy' } } });
		const listing = client.listDevices();
		last().receive(entry('A', 0));
		last().receive(entry('B', 1));
		expect((await listing).map((d) => d.device)).toEqual(['A', 'B']);
		expect(last().sent.map((s) => JSON.parse(s).payload.command)).toEqual(['list']);

		const partial = client.listDevices();
		last().receive(entry('A', 0));
		await vi.advanceTimersByTimeAsync(15_000);
		expect((await partial).map((d) => d.device)).toEqual(['A']);
	});
});

describe('FhemClient connection', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('moves on to the next profile and back to the first', async () => {
		const { client, sockets, last } = setup([home, away]);
		const states: string[] = [];
		client.onStatus((status) => states.push(status));
		client.connect();
		expect(last().url).toMatch(/^ws:\/\/192\.168\.0\.10:8083\?XHR=1/);

		last().fail();
		expect(client.status).toBe('reconnecting');
		await vi.advanceTimersByTimeAsync(2_000);
		expect(last().url).toBe('wss://fhem.example.org');
		expect(last().protocol).toBe('json');

		// no answer within 5 s counts as a failure too
		await vi.advanceTimersByTimeAsync(5_000);
		expect(last().closed).toBe(true);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(sockets).toHaveLength(3);
		expect(client.profile).toBe(home);
		last().open();
		expect(states).toEqual(['connecting', 'reconnecting', 'connecting', 'reconnecting', 'connecting', 'connected']);
	});

	it('pauses longer after ten failed tries', async () => {
		const { client, sockets, last } = setup([home]);
		client.connect();
		for (let i = 0; i < 9; i++) {
			last().fail();
			await vi.advanceTimersByTimeAsync(2_000);
		}
		expect(sockets).toHaveLength(10);
		last().fail();
		await vi.advanceTimersByTimeAsync(2_000);
		expect(sockets).toHaveLength(10);
		await vi.advanceTimersByTimeAsync(3_000);
		expect(sockets).toHaveLength(11);
	});

	it('reconnects after FHEM closes the connection and asks again for what was in flight', async () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		const lamp = client.getDevice('Lamp');
		await vi.advanceTimersByTimeAsync(50);
		last().onclose?.({});
		expect(client.devices.size).toBe(0);

		await vi.advanceTimersByTimeAsync(2_000);
		last().open();
		expect(last().sent).toEqual(['jsonlist2 Lamp']);
		last().receive(jsonlist('Lamp', [{ name: 'Lamp', readings: {} }]));
		expect(await lamp).not.toBeNull();
	});

	it('stops on disconnect and answers waiting requests with null', async () => {
		const { client, sockets, last } = setup([home]);
		client.connect();
		const lamp = client.getDevice('Lamp');
		client.disconnect();
		expect(last().closed).toBe(true);
		expect(await lamp).toBeNull();
		await vi.advanceTimersByTimeAsync(10_000);
		expect(sockets).toHaveLength(1);
		expect(client.status).toBe('idle');
	});

	it('does not connect without an address', () => {
		const { client, sockets } = setup([{ ...home, IP: '' }]);
		client.connect();
		expect(sockets).toHaveLength(0);
	});
});

describe('FhemClient with the websocket module', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('subscribes to fetched devices once and reads their events', async () => {
		const { client, last } = setup([away]);
		client.connect();
		last().open();
		const lamp = client.getDevice('Lamp');
		await vi.advanceTimersByTimeAsync(50);
		expect(JSON.parse(last().sent[0]!)).toEqual({ type: 'command', payload: { command: 'list', arg: 'Lamp' } });

		last().receive(JSON.stringify({ type: 'listentry', payload: { arg: 'Lamp', name: 'Lamp', index: 0, num: 1, internals: { NR: 4 }, readings: { state: { Value: 'on', Time: '' } } } }));
		expect((await lamp)?.id).toBe(4);
		await client.getDevice('Lamp');
		expect(last().sent.map((s) => JSON.parse(s).payload.command)).toEqual(['list', 'subscribe']);

		const states: unknown[] = [];
		client.listen('c', 'Lamp', (device) => states.push(device.readings.state?.Value));
		last().receive(JSON.stringify({ type: 'event', payload: { name: 'Lamp', changed: { STATE: 'off' } } }));
		expect(states).toEqual(['off']);
	});
});

describe('demo backend', () => {
	it('serves the demo devices and applies set commands', async () => {
		const client = new FhemClient({ profiles: [demoProfile], socket: createDemoSocket(), timings: { batch: 0 } });
		client.connect();
		await vi.waitFor(() => expect(client.status).toBe('connected'));

		const [demo, temp, missing] = await Promise.all([client.getDevice('DEMO'), client.getDevice('TEMP'), client.getDevice('NOPE')]);
		expect(demo?.readings.value_int?.Value).toBe(10);
		expect(temp?.readings.desiredTemp?.Value).toBe(25);
		expect(missing).toBeNull();

		const changes: string[] = [];
		client.listen('a', 'DEMO', (d) => changes.push(String(d.readings.state?.Value)));
		client.listen('b', 'TEMP', (d) => changes.push(String(d.readings.desiredTemp?.Value)));
		client.set('DEMO', 'on');
		client.set('TEMP', 'desiredTemp 22');
		await vi.waitFor(() => expect(changes).toEqual(['on', '22']));

		const listed = await client.listDevices();
		expect(listed.find((d) => d.device === 'DEMO')?.internals.STATE).toBe('on');
		client.disconnect();
	}, 10_000);
});

describe('testConnection', () => {
	it('is true when the socket opens and false when it fails', async () => {
		const opens = (succeed: boolean) => () => {
			const socket = new FakeSocket('');
			queueMicrotask(() => (succeed ? socket.open() : socket.fail()));
			return socket;
		};
		expect(await testConnection(home, opens(true))).toBe(true);
		expect(await testConnection(home, opens(false))).toBe(false);
		expect(await testConnection(home, () => { throw new SyntaxError('bad url'); })).toBe(false);
	});
});

describe('shared config', () => {
	const config = { versionCode: '4.3.8', rooms: [{ ID: 0, UID: 'r1', name: 'Living', icon: 'home', components: [] }] };

	it('accepts the config as object or text and rejects anything else', () => {
		expect(parseSharedConfig(config)).toEqual(config);
		expect(parseSharedConfig(JSON.stringify(config))).toEqual(config);
		for (const bad of [null, 'nope', [], { rooms: [] }, { versionCode: '1', rooms: [] }, { rooms: config.rooms }]) {
			expect(parseSharedConfig(bad)).toBeNull();
		}
	});

	it('writes it as base64 through Perl, past FHEM\'s set magic', () => {
		const { client, last } = setup([home]);
		client.connect();
		last().open();
		// what set magic would have changed: [device:reading], {(perl)}, double spaces; and a semicolon, umlauts
		const tricky = { ...config, rooms: [{ ...config.rooms[0]!, name: 'Küche  [lamp:state] {(1)}', color: 'a;b' }] };
		expect(writeSharedConfig(client, { enabled: true, device: 'FN', reading: 'config' }, tricky)).toBe(true);
		const sent = last().sent[0]!;
		const encoded = sent.match(/decode_base64\('([A-Za-z0-9+/=]+)'\)/)![1]!;
		expect(new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)))).toBe(JSON.stringify(tricky));
		expect(sent).toContain(`$defs{'FN'}`);
		expect(sent).toContain(`readingsSingleUpdate($hash, 'config', decode_base64(`);
		// FHEM splits command chains at single semicolons: the Perl's are doubled, the value holds none
		expect(sent.replaceAll(';;', '')).not.toContain(';');
		expect(writeSharedConfig(client, { enabled: false, device: 'FN', reading: 'config' }, tricky)).toBe(false);
		expect(writeSharedConfig(client, { enabled: true, device: "FN'; system('x')", reading: 'config' }, tricky)).toBe(false);
	});
});
