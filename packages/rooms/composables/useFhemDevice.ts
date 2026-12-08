import type { FhemDevice, ReadingValue } from '@org/fhem';

export type DeviceState = 'ready' | 'loading' | 'offline' | 'no-device' | 'no-reading';

export interface DeviceNeed {
	device: string;
	reading?: string;
	/** what the component can't do without (the old fhemDeviceConfig): the connection, the device, or its reading */
	need: 'connection' | 'device' | 'reading';
}

/**
 * One component's device: fetched when connected, kept current by FHEM's updates, released when the component goes.
 * `uid` is the component's UID (one listener per component). `need` null: the component needs nothing from FHEM.
 */
export function useFhemDevice(uid: string, need: MaybeRefOrGetter<DeviceNeed | null>) {
	const { client, status } = useConnection();
	const device = shallowRef<FhemDevice | null>(null);
	const state = ref<DeviceState>('loading');
	let offlineTimer: ReturnType<typeof setTimeout> | undefined;
	let run = 0;

	watch([status, () => toValue(need), client], async ([connection, wanted, fhem]) => {
		const current = ++run;
		clearTimeout(offlineTimer);
		fhem?.unlisten(uid);
		if (!wanted) return void (state.value = 'ready');
		if (connection !== 'connected' || !fhem) {
			// as the old app: a loader first, the connection error after 5 s
			state.value = 'loading';
			offlineTimer = setTimeout(() => (state.value = 'offline'), 5_000);
			return;
		}
		if (wanted.need === 'connection') return void (state.value = 'ready');

		state.value = 'loading';
		const found = await fhem.getDevice(wanted.device, wanted.reading ?? '');
		if (current !== run) return; // the connection or the device changed meanwhile
		device.value = found;
		if (!found) return void (state.value = 'no-device');
		if (wanted.need === 'reading' && wanted.reading && !(wanted.reading in found.readings)) return void (state.value = 'no-reading');
		state.value = 'ready';
		fhem.listen(uid, wanted.device, (updated) => {
			device.value = { ...updated };
		});
	}, { immediate: true, deep: true });

	onScopeDispose(() => {
		clearTimeout(offlineTimer);
		client.value?.unlisten(uid);
	});

	/** A reading's value, by default the one the component was set up with. */
	const value = (reading = toValue(need)?.reading ?? 'state'): ReadingValue | undefined => device.value?.readings[reading]?.Value;
	const fhem = () => client.value;

	return {
		device,
		state,
		value,
		set: (value: unknown) => (device.value ? fhem()?.set(device.value.device, value) : false),
		setReading: (reading: string, value: unknown) => (device.value ? fhem()?.setReading(device.value.device, reading, value) : false),
		command: (command: string) => fhem()?.command(command) ?? false,
	};
}
