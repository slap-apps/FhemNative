import { type FhemComponentSettings, type FhemDevice, type Room, FhemClient, createDemoSocket, demoProfile, fhemTime } from '@org/fhem';

// The demo: a fake FHEM in the browser (createDemoSocket) with devices for nearly every component, and two rooms in
// the old app's storage format. The website's demo uses it; the app's demo mode (MIGRATION.md, phase 6) can too.

function device(id: number, name: string, readings: Record<string, unknown>): FhemDevice {
	const Time = fhemTime();
	return {
		id,
		device: name,
		readings: Object.fromEntries(Object.entries(readings).map(([key, Value]) => [key, { Value, Time }])) as FhemDevice['readings'],
		internals: { NR: id, TYPE: 'dummy' },
		attributes: {},
	};
}

/** Four days of a PROPLANTA forecast (readings fcN_…), the shape the Weather component reads. */
function forecast(): Record<string, unknown> {
	const readings: Record<string, unknown> = { state: 'T: 6.6 H: 93', temperature: 6.6, humidity: 93 };
	for (let day = 0; day < 4; day++) {
		const date = new Date(Date.now() + day * 86_400_000);
		const base = 4 - day * 1.5;
		const p = `fc${day}_`;
		readings[`${p}date`] = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
		const temps = [0, 3, 6, 9, 12, 15, 18, 21].map((hour) => Math.round((base + 4 * Math.sin(((hour - 8) / 24) * 2 * Math.PI)) * 10) / 10);
		['00', '03', '06', '09', '12', '15', '18', '21'].forEach((h, n) => {
			readings[`${p}temp${h}`] = temps[n];
			readings[`${p}rain${h}`] = Math.round(Math.max(0, Math.sin((n + day) * 1.3)) * 18) / 10;
			readings[`${p}wind${h}`] = 8 + ((n * 7 + day * 5) % 17);
		});
		readings[`${p}tempMax`] = Math.max(...temps);
		readings[`${p}tempMin`] = Math.min(...temps);
		readings[`${p}rain`] = Math.round((2 + day * 1.7) * 10) / 10;
	}
	return readings;
}

export function demoDevices(): FhemDevice[] {
	return [
		device(1, 'Lamp_WZ', { state: 'on', pct: 70 }),
		device(2, 'Lamp_Floor', { state: 'off' }),
		device(3, 'RGB_Strip', { state: 'on', RGB: 'FF8A3D' }),
		device(4, 'Thermostat_WZ', { state: 'auto', 'desired-temp': 21.5, 'measured-temp': 20.8, humidity: 48, valve: 34 }),
		device(5, 'AV', { state: 'on', input: 'hdmi1', volume: 35 }),
		device(6, 'Heating_Mode', { state: 'auto' }),
		device(7, 'Fan_Kitchen', { state: 'on', pct: 40 }),
		device(8, 'Timer_Kitchen', { state: 'active', 'off-time': '23:00' }),
		device(9, 'Sensor_Outside', { state: 'ok', temperature: 6.6, humidity: 93, battery: 'ok' }),
		device(10, 'WetterProplanta', forecast()),
	];
}

let uid = 0;
const at = (name: string, top: number, left: number, width: number, height: number, inputs: Record<string, unknown>, components?: FhemComponentSettings['components']): FhemComponentSettings => ({
	UID: `demo-${++uid}`,
	name,
	position: { top: `${top}%`, left: `${left}%`, width: `${width}%`, height: `${height}%`, zIndex: 2 },
	inputs,
	...(components && { components }),
});
const container = (id: string, components: FhemComponentSettings[]) => ({ containerUID: `demo-${id}`, components });

/** Two rooms laid out for a phone, as the old app stored them (only inputs that differ from the defaults). */
export function demoRooms(): Room[] {
	uid = 0;
	return [
		{
			ID: 0, UID: 'demo-living', name: 'Wohnzimmer', icon: 'home',
			components: [
				at('Box', 2, 4, 92, 30, { headline: 'Licht' }),
				at('Switch', 8, 8, 84, 7, { device: 'Lamp_WZ', customLabels: true, label: 'Deckenlicht', info: 'Wohnzimmer' }),
				at('Slider', 16, 8, 66, 7, { device: 'Lamp_WZ', reading: 'pct', setReading: 'pct', sliderType: 'ios-slider', labelExtension: '%' }),
				at('Color Picker', 16, 78, 14, 7, { device: 'RGB_Strip', reading: 'RGB', setReading: 'RGB', usePopup: true }),
				at('Switch', 24, 8, 84, 7, { device: 'Lamp_Floor', customLabels: true, label: 'Stehlampe' }),
				at('Thermostat', 34, 4, 46, 24, { device: 'Thermostat_WZ', reading: 'desired-temp', setReading: 'desired-temp', displayReading: 'measured-temp', min: 5, max: 30, steps: 0.5 }),
				at('Label', 34, 54, 42, 6, { label: 'Außen', size: 13 }),
				at('Label', 39, 54, 42, 9, { device: 'Sensor_Outside', reading: 'temperature', labelExtension: '°C', size: 30 }),
				at('Button Multistate', 50, 54, 42, 8, { device: 'Heating_Mode', label: 'Heizung', getOn: 'auto,eco,off', setOn: 'auto,eco,off', icons: ['thermometer-half', 'leaf', 'power'] }),
				at('Select', 60, 4, 92, 7, { device: 'AV', reading: 'input', setReading: 'input', items: 'hdmi1,hdmi2,tv', alias: 'HDMI 1,HDMI 2,TV', useAlias: true }),
				at('Button Menu', 69, 4, 92, 7, { room: 'Küche', label: 'Zur Küche', icon: 'cafe' }),
				at('Tabs', 78, 4, 92, 20, { containerPages: 2, icons: ['desktop', 'sunny'] }, [
					container('tabs-av', [
						at('Slider', 15, 5, 90, 30, { device: 'AV', reading: 'volume', setReading: 'volume', sliderType: 'box' }),
						at('Switch', 55, 5, 90, 35, { device: 'AV', customLabels: true, label: 'AV-Receiver' }),
					]),
					container('tabs-sun', [
						at('Icon', 20, 5, 20, 60, { device: 'Lamp_Floor', iconOn: 'sunny', iconOff: 'moon' }),
						at('Label', 20, 30, 65, 60, { label: 'Abendmodus', size: 18 }),
					]),
				]),
			],
		},
		{
			ID: 1, UID: 'demo-kitchen', name: 'Küche', icon: 'cafe',
			components: [
				at('Weather', 2, 4, 92, 34, { device: 'WetterProplanta' }),
				at('Clock', 38, 4, 44, 18, { style: 'analog' }),
				at('Time Picker', 38, 52, 44, 8, { device: 'Timer_Kitchen', reading: 'off-time', setReading: 'off-time', customLabels: true, label: 'Licht aus', info: 'jeden Abend' }),
				at('Button', 48, 52, 44, 8, { device: 'Fan_Kitchen', label: 'Lüfter', iconOn: 'fan', iconOff: 'fan' }),
				at('Circle Slider', 58, 4, 44, 22, { device: 'Fan_Kitchen', reading: 'pct', setReading: 'pct', label: 'Lüfter', labelExtension: '%', step: 1 }),
				at('Popup', 58, 52, 20, 10, { headline: 'Außensensor', iconOn: 'information-circle', iconOff: 'information-circle', width: 80, height: 50 }, [
					container('popup', [at('Table', 4, 4, 92, 92, { device: 'Sensor_Outside', showTime: true })]),
				]),
				at('Button Menu', 82, 4, 92, 7, { room: 'Wohnzimmer', label: 'Zum Wohnzimmer', icon: 'home' }),
			],
		},
	];
}

/** A client on the fake FHEM, ready for provideConnection(). */
export function createDemoClient(): FhemClient {
	return new FhemClient({ profiles: [demoProfile], socket: createDemoSocket(demoDevices()) });
}
