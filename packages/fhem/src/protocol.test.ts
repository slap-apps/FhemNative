import { describe, expect, it } from 'vitest';
import { protocols } from './protocol';
import type { ConnectionProfile } from './types';
import { parseSets, parseValue } from './values';

const profile: ConnectionProfile = {
	IP: '192.168.0.10',
	PORT: '8083',
	WSS: false,
	type: 'fhemweb',
	basicAuth: false,
	USER: '',
	PASSW: '',
};

describe('parseValue', () => {
	it.each([
		['12', 12],
		['-3.5', -3.5],
		['.5', 0.5],
		['012', '012'],
		['1.50', '1.50'],
		['true', true],
		['on', 'on'],
		['', ''],
		['{"a":1}', { a: 1 }],
		[null, null],
		[7, 7],
	])('%j → %j', (raw, value) => {
		expect(parseValue(raw)).toEqual(value);
	});
});

describe('parseSets', () => {
	it('reads FHEMWEB PossibleSets: widgets carry no values, plain lists do', () => {
		expect(parseSets('on:noArg off toggle dim:slider,0,1,100 input:hdmi1,hdmi2 rgb:colorpicker,RGB ? ')).toEqual({
			on: [], off: [], toggle: [], dim: [], input: ['hdmi1', 'hdmi2'], rgb: [],
		});
	});

	it('reads the websocket module\'s sets object the same way', () => {
		expect(parseSets({ on: null, dim: ['slider', '0', '1', '100'], input: ['hdmi1', 'hdmi2'], 'desired-temp': ['5', '5.5'] })).toEqual({
			on: [], dim: [], input: ['hdmi1', 'hdmi2'], 'desired-temp': ['5', '5.5'],
		});
		expect(parseSets(undefined)).toEqual({});
	});
});

describe('urls', () => {
	it('fhemweb asks for JSON status lines', () => {
		expect(protocols.fhemweb.url(profile)).toMatch(/^ws:\/\/192\.168\.0\.10:8083\?XHR=1&inform=type=status;filter=\.\*;fmt=JSON&timestamp=\d+$/);
	});

	it('puts basic auth into the url and wss when asked', () => {
		const url = protocols.websocket.url({ ...profile, type: 'websocket', WSS: true, PORT: '', basicAuth: true, USER: 'me', PASSW: 'p@ss' });
		expect(url).toBe('wss://me:p%40ss@192.168.0.10');
	});
});

describe('fhemweb', () => {
	const parse = (lines: unknown[][], known: string[]) => protocols.fhemweb.parse(lines.map((l) => JSON.stringify(l)).join('\n') + '\n', known);

	it('reads a jsonlist2 answer with its Arg', () => {
		const answer = JSON.stringify({
			Arg: 'jsonlist2 (Lamp|Heater)',
			Results: [{ Name: 'Lamp', Internals: { NR: '5' }, Readings: { state: { Value: 'on', Time: 't' } }, Attributes: {} }],
		});
		expect(parse([[answer]], [])).toEqual([
			{
				type: 'list',
				arg: '(Lamp|Heater)',
				done: true,
				devices: [{ id: 5, device: 'Lamp', readings: { state: { Value: 'on', Time: 't' } }, internals: { NR: '5' }, attributes: {} }],
			},
		]);
	});

	it('keeps PossibleSets, internals and attributes of a jsonlist2 answer', () => {
		const answer = JSON.stringify({
			Arg: 'jsonlist2 .*',
			Results: [{ Name: 'Lamp', PossibleSets: 'on off dim:slider,0,1,100', Internals: { NR: '5', TYPE: 'HUEDevice', STATE: 'on' }, Readings: {}, Attributes: { room: 'Wohnzimmer,Licht', alias: 'Decke' } }],
		});
		expect(parse([[answer]], [])).toEqual([
			{
				type: 'list', arg: '.*', done: true,
				devices: [{ id: 5, device: 'Lamp', readings: {}, internals: { NR: '5', TYPE: 'HUEDevice', STATE: 'on' }, attributes: { room: 'Wohnzimmer,Licht', alias: 'Decke' }, sets: { on: [], off: [], dim: [] } }],
			},
		]);
	});

	it('passes on error answers and skips empty ones', () => {
		expect(parse([['Unknown argument foo']], [])).toEqual([{ type: 'reply', text: 'Unknown argument foo' }]);
		expect(parse([['']], [])).toEqual([]);
	});

	it('splits notifications by device, also several devices in one frame', () => {
		const messages = parse(
			[
				['Lamp', 'off', '<div/>'],
				['Lamp-level', '10', '10'],
				['Lamp-level-ts', '2026-12-08 10:00:00', '2026-12-08 10:00:00'],
				['Lamp.Bad-state', 'on', 'on'],
				['Unknown-state', 'on', 'on'],
			],
			['Lamp', 'Lamp.Bad'],
		);
		expect(messages).toEqual([
			{ type: 'update', device: 'Lamp', changes: { STATE: 'off', level: 10 }, times: { level: '2026-12-08 10:00:00' } },
			{ type: 'update', device: 'Lamp.Bad', changes: { state: 'on' }, times: {} },
		]);
	});

	it('keeps readings with dashes in their name', () => {
		expect(parse([['Lamp-power-on-time', '5', '5']], ['Lamp'])).toEqual([
			{ type: 'update', device: 'Lamp', changes: { 'power-on-time': 5 }, times: {} },
		]);
	});
});

describe('websocket module', () => {
	it('reads list entries, events and command replies', () => {
		const parse = (message: unknown) => protocols.websocket.parse(JSON.stringify(message), []);
		expect(parse({ type: 'listentry', payload: { arg: 'Lamp', name: 'Lamp', index: 0, num: 1, internals: { NR: 3 }, readings: {} } })).toEqual([
			{ type: 'list', arg: 'Lamp', done: true, devices: [{ id: 3, device: 'Lamp', readings: {}, internals: { NR: 3 }, attributes: {} }] },
		]);
		expect(parse({ type: 'event', payload: { name: 'Lamp', changed: { STATE: 'on', level: '20' } } })).toEqual([
			{ type: 'update', device: 'Lamp', changes: { STATE: 'on', level: 20 }, times: {} },
		]);
		expect(parse({ type: 'commandreply', payload: { reply: '' } })).toEqual([]);
	});

	it('keeps the set list of a list entry', () => {
		const [message] = protocols.websocket.parse(JSON.stringify({ type: 'listentry', payload: { arg: '.*', name: 'Lamp', index: 0, num: 2, sets: { on: null, off: null } } }), []);
		expect(message).toMatchObject({ done: false, devices: [{ device: 'Lamp', sets: { on: [], off: [] } }] });
	});

	it('subscribes to exactly one device', () => {
		const { payload } = JSON.parse(protocols.websocket.subscribe!('Lamp.Bad'));
		expect(new RegExp(payload.name).test('Lamp.Bad')).toBe(true);
		expect(new RegExp(payload.name).test('Lamp.Bad2')).toBe(false);
		expect(new RegExp(payload.name).test('LampxBad')).toBe(false);
	});
});
