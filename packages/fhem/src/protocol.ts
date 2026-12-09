import type { ConnectionProfile, ConnectionType, FhemDevice } from './types';
import { parseReadings, parseSets, parseValue } from './values';

/** What arrives from FHEM, the same for both connection types. */
export type FhemMessage =
	/** devices asked for with `list`; `arg` is the device spec that was asked for, `done` when the answer is complete */
	| { type: 'list'; arg: string; devices: FhemDevice[]; done: boolean }
	/** readings that changed; `STATE` is the device's state line (used for the `state` reading when that has no line of its own) */
	| { type: 'update'; device: string; changes: Record<string, unknown>; times: Record<string, string> }
	/** FHEM's answer to a command, usually an error text */
	| { type: 'reply'; text: string };

export interface Protocol {
	url(profile: ConnectionProfile): string;
	/** websocket subprotocol, if the server needs one */
	subprotocol?: string;
	list(devspec: string): string;
	command(command: string): string;
	/** only the websocket module sends events per subscription; FHEMWEB sends everything */
	subscribe?(device: string): string;
	/** `known`: the device names the client holds; FHEMWEB names a reading "device-reading" and device names have no "-" */
	parse(frame: string, known: Iterable<string>): FhemMessage[];
}

function baseUrl(profile: ConnectionProfile): string {
	const auth = profile.basicAuth
		? `${encodeURIComponent(decodeURIComponent(profile.USER))}:${encodeURIComponent(decodeURIComponent(profile.PASSW))}@`
		: '';
	return `${profile.WSS ? 'wss' : 'ws'}://${auth}${profile.IP}${profile.PORT ? `:${profile.PORT}` : ''}`;
}

function toDevice(raw: Record<string, any>, capital: boolean): FhemDevice {
	const internals = (capital ? raw.Internals : raw.internals) ?? {};
	const sets = capital ? raw.PossibleSets : raw.sets;
	return {
		id: Number(internals.NR ?? 0),
		device: capital ? raw.Name : raw.name,
		readings: parseReadings(capital ? raw.Readings : raw.readings),
		internals,
		attributes: (capital ? raw.Attributes : raw.attributes) ?? {},
		...(sets != null && { sets: parseSets(sets) }),
	};
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** FHEMWEB with `attr WEB longpoll websocket`: commands as plain text, answers and notifications as JSON lines. */
const fhemweb: Protocol = {
	// `timestamp`: only changes from now on, not every device's state at connect
	url: (profile) => `${baseUrl(profile)}?XHR=1&inform=type=status;filter=.*;fmt=JSON&timestamp=${Date.now()}`,
	list: (devspec) => `jsonlist2 ${devspec}`,
	command: (command) => command,
	parse(frame, known) {
		const messages: FhemMessage[] = [];
		const updates = new Map<string, Extract<FhemMessage, { type: 'update' }>>();
		const names = [...known];
		const update = (device: string) => {
			let message = updates.get(device);
			if (!message) updates.set(device, (message = { type: 'update', device, changes: {}, times: {} }));
			return message;
		};

		for (const line of frame.split('\n')) {
			if (!line || line === '[""]') continue;
			let parts: unknown;
			try {
				parts = JSON.parse(line);
			} catch {
				continue;
			}
			if (!Array.isArray(parts) || typeof parts[0] !== 'string') continue;

			// a command's answer: ["<output>"]
			if (parts.length === 1) {
				const text = parts[0];
				let list: { Arg?: string; Results?: Record<string, any>[] } | undefined;
				try {
					list = JSON.parse(text);
				} catch {
					// plain text answer
				}
				if (list && Array.isArray(list.Results)) {
					messages.push({
						type: 'list',
						arg: String(list.Arg ?? '').replace(/^jsonlist2\s+/, ''),
						devices: list.Results.map((raw) => toDevice(raw, true)),
						done: true,
					});
				} else if (text.trim()) {
					messages.push({ type: 'reply', text });
				}
				continue;
			}

			// a notification: ["device", STATE, html] or ["device-reading", value, value] or ["device-reading-ts", time, time]
			const [id, value] = parts as [string, string];
			if (names.includes(id)) {
				update(id).changes.STATE = parseValue(value);
				continue;
			}
			const device = names.find((name) => id.startsWith(`${name}-`));
			if (!device) continue;
			const reading = id.slice(device.length + 1);
			if (reading.endsWith('-ts')) update(device).times[reading.slice(0, -3)] = value;
			else update(device).changes[reading] = parseValue(value);
		}
		return [...messages, ...updates.values()];
	},
};

/** FHEM's websocket module (fhem/websocket/10_websocket_json.pm): JSON both ways. */
const websocket: Protocol = {
	url: baseUrl,
	subprotocol: 'json',
	list: (devspec) => JSON.stringify({ type: 'command', payload: { command: 'list', arg: devspec } }),
	command: (command) => JSON.stringify({ type: 'command', payload: { command } }),
	// the module matches `name` as a regular expression: anchored, so "Licht" doesn't also subscribe "Licht_Bad"
	subscribe: (device) =>
		JSON.stringify({
			type: 'command',
			payload: { command: 'subscribe', arg: device, name: `^${escapeRegExp(device)}$`, type: '.*', changed: '.*' },
		}),
	parse(frame) {
		let message: { type?: string; payload?: Record<string, any> };
		try {
			message = JSON.parse(frame);
		} catch {
			return [];
		}
		const payload = message.payload ?? {};
		switch (message.type) {
			case 'listentry':
				return [
					{
						type: 'list',
						arg: String(payload.arg ?? ''),
						devices: [toDevice(payload, false)],
						done: payload.index === payload.num - 1,
					},
				];
			case 'event': {
				const changes: Record<string, unknown> = {};
				for (const [key, value] of Object.entries(payload.changed ?? {})) changes[key] = parseValue(value);
				return [{ type: 'update', device: payload.name, changes, times: {} }];
			}
			case 'commandreply':
				return payload.reply ? [{ type: 'reply', text: String(payload.reply) }] : [];
			default:
				return [];
		}
	},
};

export const protocols: Record<ConnectionType, Protocol> = { fhemweb, websocket };
