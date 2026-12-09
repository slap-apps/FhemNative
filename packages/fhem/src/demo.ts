import type { SocketFactory, SocketLike } from './client';
import type { ConnectionProfile, FhemDevice } from './types';
import { fhemTime } from './values';

/** The profile the demo mode connects with; any address works, the demo socket never leaves the browser. */
export const demoProfile: ConnectionProfile = {
	IP: 'demo',
	PORT: '',
	WSS: false,
	type: 'websocket',
	basicAuth: false,
	USER: '',
	PASSW: '',
};

/** The demo devices. */
function demoDevices(): FhemDevice[] {
	const Time = fhemTime();
	const device = (id: number, name: string, readings: Record<string, unknown>): FhemDevice => ({
		id,
		device: name,
		readings: Object.fromEntries(Object.entries(readings).map(([key, Value]) => [key, { Value, Time }])) as FhemDevice['readings'],
		internals: { NR: id },
		attributes: {},
	});
	return [
		device(0, 'DEMO', { value_int: 10, value_float: 50.1, value_bool: true, value_bool_form: 'on', state: 'off' }),
		device(1, 'TEMP', { currentTemp: 20, desiredTemp: 25 }),
		device(2, 'AV', { input: 'hdmi1', inputName: 'TV', sources: 'hdmi1,hdmi2', power: 'off' }),
	];
}

/**
 * A fake FHEM speaking the websocket module's JSON (fhem/websocket/10_websocket_json.pm), for the demo mode:
 * `new FhemClient({ profiles: [demoProfile], socket: createDemoSocket() })`. The devices live as long as the factory.
 */
export function createDemoSocket(devices = demoDevices()): SocketFactory {
	return () => {
		const socket: SocketLike = {
			onopen: null,
			onmessage: null,
			onclose: null,
			onerror: null,
			send(data) {
				const { command, arg } = (JSON.parse(data).payload ?? {}) as { command?: string; arg?: string };
				if (command === 'list') {
					const pattern = new RegExp(`^(?:${arg})$`);
					const found = devices.filter((d) => pattern.test(d.device));
					// as the module sends it: STATE among the internals, the set list as `sets`
					found.forEach((d, index) =>
						emit('listentry', {
							arg, name: d.device, index, num: found.length, readings: d.readings, attributes: d.attributes, sets: d.sets ?? {},
							internals: { ...d.internals, STATE: d.readings.state?.Value ?? d.internals.STATE ?? '' },
						}),
					);
				} else if (command && command !== 'subscribe') {
					run(command.replaceAll(';;', ';'));
				}
			},
			close() {
				queueMicrotask(() => socket.onclose?.({}));
			},
		};
		const emit = (type: string, payload: unknown) =>
			queueMicrotask(() => socket.onmessage?.({ data: JSON.stringify({ type, payload }) }));

		// `set DEV value` sets state, `set DEV reading value` and `setReading DEV reading value` set that reading
		const run = (command: string) => {
			const [verb, name, ...rest] = command.split(' ');
			const device = devices.find((d) => d.device === name);
			if (!device || (verb !== 'set' && verb !== 'setReading') || !rest.length) {
				return emit('commandreply', { command, reply: `Unknown command or device: ${command}` });
			}
			const reading = rest.length > 1 && (verb === 'setReading' || rest[0]! in device.readings) ? rest.shift()! : 'state';
			const value = rest.join(' ');
			device.readings[reading] = { Value: value, Time: fhemTime() };
			emit('event', { name, type: 'dummy', arg: name, changed: { [reading]: value } });
		};

		queueMicrotask(() => socket.onopen?.({}));
		return socket;
	};
}
