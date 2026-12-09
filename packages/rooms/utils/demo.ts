import { type FhemComponentSettings, type FhemDevice, type Room, FhemClient, createDemoSocket, demoProfile, fhemTime, parseSets } from '@org/fhem';
import { percent } from './tree';

// The demo: a fake FHEM in the browser (createDemoSocket) with devices for nearly every component, and two rooms in
// the stored room format. The website's demo uses it; the app's demo mode can too.

/** `fhem`: what the device browser shows (TYPE, room and alias attributes) and its set list as FHEM writes it. */
function device(id: number, name: string, readings: Record<string, unknown>, fhem: { TYPE?: string, room?: string, alias?: string, sets?: string } = {}): FhemDevice {
	const Time = fhemTime();
	const { TYPE = 'dummy', sets = '', ...attributes } = fhem;
	return {
		id,
		device: name,
		readings: Object.fromEntries(Object.entries(readings).map(([key, Value]) => [key, { Value, Time }])) as FhemDevice['readings'],
		internals: { NR: id, TYPE },
		attributes,
		sets: parseSets(sets),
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

/** A made-up album cover (an SVG data URL), the kind of address an Image reads from a media player's reading. */
function cover(): string {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#ff8a3d"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="100" height="100" rx="12" fill="url(#g)"/><circle cx="50" cy="50" r="26" fill="none" stroke="#fff" stroke-width="4" opacity=".85"/><circle cx="50" cy="50" r="6" fill="#fff"/></svg>';
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function demoDevices(): FhemDevice[] {
	return [
		device(1, 'Lamp_WZ', { state: 'on', pct: 70 }, { TYPE: 'HUEDevice', room: 'Wohnzimmer,Licht', alias: 'Deckenlicht', sets: 'on:noArg off:noArg toggle:noArg pct:slider,0,1,100' }),
		device(2, 'Lamp_Floor', { state: 'off' }, { TYPE: 'HUEDevice', room: 'Wohnzimmer,Licht', alias: 'Stehlampe', sets: 'on:noArg off:noArg toggle:noArg' }),
		device(3, 'RGB_Strip', { state: 'on', RGB: 'FF8A3D' }, { TYPE: 'WifiLight', room: 'Wohnzimmer,Licht', alias: 'LED-Streifen', sets: 'on:noArg off:noArg RGB:colorpicker,RGB' }),
		device(4, 'Thermostat_WZ', { state: 'auto', 'desired-temp': 21.5, 'measured-temp': 20.8, humidity: 48, valve: 34 }, { TYPE: 'CUL_HM', room: 'Wohnzimmer,Heizung', alias: 'Heizkörper', sets: 'desired-temp:5,5.5,6,18,19,20,21,21.5,22,23,24 mode:auto,manual,boost' }),
		device(5, 'AV', { state: 'on', input: 'hdmi1', volume: 35 }, { TYPE: 'YAMAHA_AVR', room: 'Wohnzimmer', alias: 'AV-Receiver', sets: 'on:noArg off:noArg input:hdmi1,hdmi2,tv volume:slider,0,1,100 mute:on,off' }),
		device(6, 'Heating_Mode', { state: 'auto' }, { room: 'Heizung', alias: 'Heizmodus', sets: 'auto:noArg eco:noArg off:noArg' }),
		device(7, 'Fan_Kitchen', { state: 'on', pct: 40 }, { TYPE: 'Shelly', room: 'Küche', alias: 'Dunstabzug', sets: 'on:noArg off:noArg toggle:noArg pct:slider,0,1,100' }),
		device(8, 'Timer_Kitchen', { state: 'active', 'off-time': '23:00' }, { TYPE: 'WeekdayTimer', room: 'Küche', alias: 'Licht-Timer', sets: 'active:noArg inactive:noArg off-time:time' }),
		device(9, 'Sensor_Outside', { state: 'ok', temperature: 6.6, humidity: 93, battery: 'ok' }, { TYPE: 'LaCrosse', room: 'Draußen', alias: 'Außensensor' }),
		device(10, 'WetterProplanta', forecast(), { TYPE: 'PROPLANTA', room: 'Draußen,Wetter', alias: 'Wetter' }),
		// the Komponenten room's devices
		device(11, 'Demo_Light', { state: 'on' }, { room: 'Demo', alias: 'Licht', sets: 'on:noArg off:noArg toggle:noArg' }),
		device(12, 'Demo_Plug', { state: 'off' }, { TYPE: 'FBDECT', room: 'Demo', alias: 'Steckdose', sets: 'on:noArg off:noArg toggle:noArg' }),
		device(13, 'Demo_Mode', { state: 'eco' }, { room: 'Demo', alias: 'Modus', sets: 'auto:noArg eco:noArg off:noArg' }),
		device(14, 'Demo_Color', { state: 'on', RGB: '3DA5FF' }, { TYPE: 'HUEDevice', room: 'Demo', alias: 'Farblicht', sets: 'on:noArg off:noArg RGB:colorpicker,RGB' }),
		device(15, 'Demo_Dimmer', { state: 'on', pct: 60, volume: 35, blinds: 70, brightness: 45, level: 55 }, { room: 'Demo', alias: 'Dimmer', sets: 'on:noArg off:noArg pct:slider,0,1,100 volume:slider,0,1,100 blinds:slider,0,1,100 brightness:slider,0,1,100 level:slider,0,1,100' }),
		device(16, 'Demo_Climate', { state: 'auto', 'desired-temp': 21, 'measured-temp': 19.5, bath: 23, 'bath-measured': 23.5 }, { TYPE: 'MAX', room: 'Demo,Heizung', alias: 'Klima', sets: 'desired-temp:slider,5,0.5,30 bath:slider,5,0.5,30 mode:auto,manual,boost' }),
		device(17, 'Demo_Media', { state: 'play', input: 'hdmi1', inputs: 'hdmi1,hdmi2,tv,radio', cover: cover(), html: 'Läuft: <i>Radio Paradise</i>' }, { TYPE: 'SONOSPLAYER', room: 'Demo', alias: 'Musik', sets: 'play:noArg pause:noArg stop:noArg input:hdmi1,hdmi2,tv,radio' }),
		device(18, 'Demo_Timer', { state: 'active', 'on-time': '06:30', 'off-time': '22:15' }, { TYPE: 'WeekdayTimer', room: 'Demo', alias: 'Zeitschaltuhr', sets: 'active:noArg inactive:noArg on-time:time off-time:time' }),
		device(19, 'Demo_Sensor', { state: 'ok', temperature: 24.3, humidity: 61, co2: 1350, battery: 'ok' }, { TYPE: 'netatmo', room: 'Demo', alias: 'Raumklima' }),
		// devices without a room, as every FHEM has
		device(20, 'global', { state: 'no definition' }, { TYPE: 'Global' }),
		device(21, 'WEB', { state: 'Initialized' }, { TYPE: 'FHEMWEB', sets: 'rereadicons:noArg clearSvgCache:noArg' }),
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

// the Komponenten room's grid: 4% margins, two columns with a 2% gap
const L = 4, R = 51, W = 45, F = 92;
// the headings start the sections that the desktop layout puts into columns (desktopComponents)
const headings = new Set<string>();
const heading = (text: string, top: number) => {
	const label = at('Label', top, L, F, 5, { label: text, size: 18, textStyle: 'bold' });
	headings.add(label.UID);
	return label;
};
const caption = (text: string, top: number, left = L, width = F) => at('Label', top, left, width, 3, { label: text, size: 12, color: 'var(--ui-text-muted)' });
const captions = (top: number, left: string, right: string) => [caption(left, top, L, W), caption(right, top, R, W)];
/** in front of later components, for menus that open over them */
const front = (component: FhemComponentSettings) => ({ ...component, position: { ...component.position, zIndex: 3 } });
const iframe = (text: string) => `data:text/html,${encodeURIComponent(`<body style="margin:0;height:100vh;display:grid;place-items:center;font:600 15px system-ui;background:linear-gradient(135deg,#ff8a3d,#7c3aed);color:#fff">${text}</body>`)}`;

/**
 * Three rooms as rooms store them (only inputs that differ from the defaults); the third shows every component in its
 * variations. Positions are percent of the room's box, so a layout fits one shape of screen: `phone` (portrait) or
 * `desktop` (a wide box, about 1280 × 650).
 */
export function demoRooms(layout: 'phone' | 'desktop' = 'phone'): Room[] {
	const rooms = phoneRooms();
	if (layout === 'phone') return rooms;
	return [
		{ ...rooms[0]!, components: desktopLiving() },
		{ ...rooms[1]!, components: desktopKitchen() },
		{ ...rooms[2]!, components: desktopComponents(rooms[2]!.components) },
	];
}

function desktopLiving(): FhemComponentSettings[] {
	return [
		at('Box', 3, 2, 47, 35, { headline: 'Licht' }),
		at('Switch', 10, 4, 43, 8, { device: 'Lamp_WZ', customLabels: true, label: 'Deckenlicht', info: 'Wohnzimmer' }),
		at('Slider', 19, 4, 36, 8, { device: 'Lamp_WZ', reading: 'pct', setReading: 'pct', sliderType: 'ios-slider', labelExtension: '%' }),
		at('Color Picker', 19, 42, 5, 8, { device: 'RGB_Strip', reading: 'RGB', setReading: 'RGB', usePopup: true }),
		at('Switch', 28, 4, 43, 8, { device: 'Lamp_Floor', customLabels: true, label: 'Stehlampe' }),
		at('Thermostat', 3, 52, 22, 42, { device: 'Thermostat_WZ', reading: 'desired-temp', setReading: 'desired-temp', displayReading: 'measured-temp', min: 5, max: 30, steps: 0.5 }),
		at('Label', 4, 77, 21, 6, { label: 'Außen', size: 13 }),
		at('Label', 10, 77, 21, 12, { device: 'Sensor_Outside', reading: 'temperature', labelExtension: '°C', size: 30 }),
		at('Button Multistate', 26, 77, 21, 11, { device: 'Heating_Mode', label: 'Heizung', getOn: 'auto,eco,off', setOn: 'auto,eco,off', icons: ['thermometer-half', 'leaf', 'power'] }),
		at('Tabs', 42, 2, 47, 34, { containerPages: 2, icons: ['desktop', 'sunny'] }, [
			container('tabs-av', [
				at('Slider', 15, 5, 90, 30, { device: 'AV', reading: 'volume', setReading: 'volume', sliderType: 'box' }),
				at('Switch', 55, 5, 90, 35, { device: 'AV', customLabels: true, label: 'AV-Receiver' }),
			]),
			container('tabs-sun', [
				at('Icon', 20, 5, 20, 60, { device: 'Lamp_Floor', iconOn: 'sunny', iconOff: 'moon' }),
				at('Label', 20, 30, 65, 60, { label: 'Abendmodus', size: 18 }),
			]),
		]),
		at('Select', 48, 52, 46, 10, { device: 'AV', reading: 'input', setReading: 'input', items: 'hdmi1,hdmi2,tv', alias: 'HDMI 1,HDMI 2,TV', useAlias: true }),
		at('Button Menu', 62, 52, 22, 10, { room: 'Küche', label: 'Zur Küche', icon: 'cafe' }),
	];
}

function desktopKitchen(): FhemComponentSettings[] {
	return [
		at('Weather', 3, 2, 58, 50, { device: 'WetterProplanta' }),
		at('Clock', 3, 63, 17, 32, { style: 'analog' }),
		at('Circle Slider', 3, 81, 17, 32, { device: 'Fan_Kitchen', reading: 'pct', setReading: 'pct', label: 'Lüfter', labelExtension: '%', step: 1 }),
		at('Time Picker', 39, 63, 35, 11, { device: 'Timer_Kitchen', reading: 'off-time', setReading: 'off-time', customLabels: true, label: 'Licht aus', info: 'jeden Abend' }),
		at('Button', 54, 63, 17, 11, { device: 'Fan_Kitchen', label: 'Lüfter', iconOn: 'fan', iconOff: 'fan' }),
		at('Popup', 54, 81, 8, 11, { headline: 'Außensensor', iconOn: 'information-circle', iconOff: 'information-circle', width: 40, height: 50 }, [
			container('popup', [at('Table', 4, 4, 92, 92, { device: 'Sensor_Outside', showTime: true })]),
		]),
		at('Button Menu', 57, 2, 28, 10, { room: 'Wohnzimmer', label: 'Zum Wohnzimmer', icon: 'home' }),
	];
}

/**
 * The components room for a wide box: its sections (from one heading to the next) side by side in three columns, the
 * shortest column first, each component at about its phone size (a column is about as wide as a phone; percent of a
 * portrait height × 1.1 is about the same pixels in percent of the wide box's height).
 */
function desktopComponents(phone: FhemComponentSettings[]): FhemComponentSettings[] {
	const columns = 3, gap = 2, width = (100 - gap * (columns + 1)) / columns, k = 1.1;
	const starts = phone.filter((c) => headings.has(c.UID)).map((c) => percent(c.position.top)).sort((a, b) => a - b);
	const heights = Array<number>(columns).fill(2);
	return starts.flatMap((start, n) => {
		const end = starts[n + 1] ?? Infinity;
		const section = phone.filter((c) => percent(c.position.top) >= start && percent(c.position.top) < end);
		const bottom = Math.max(...section.map((c) => percent(c.position.top) + percent(c.position.height)));
		const column = heights.indexOf(Math.min(...heights));
		const top = heights[column]!, left = gap + column * (width + gap);
		heights[column] = top + (bottom - start) * k + 3;
		return section.map((c) => ({
			...c,
			position: {
				...c.position,
				top: `${top + (percent(c.position.top) - start) * k}%`,
				left: `${left + (percent(c.position.left) * width) / 100}%`,
				width: `${(percent(c.position.width) * width) / 100}%`,
				height: `${percent(c.position.height) * k}%`,
			},
		}));
	});
}

function phoneRooms(): Room[] {
	uid = 0;
	headings.clear();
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
		{
			ID: 2, UID: 'demo-components', name: 'Komponenten', icon: 'grid',
			components: [
				heading('Objekte', 2),
				at('Box', 8, L, W, 10, { headline: 'Box' }),
				at('Box', 8, R, W, 10, { headline: 'Zentriert, fett', headerPosition: 'center', headerStyle: 'bold' }),
				at('Box', 20, L, W, 10, { headline: 'Verlauf', gradientBackground: true }),
				at('Box', 20, R, W, 10, { headline: 'Kerbe', customNotch: true, notchDefinition: '0% 0%, 82% 0%, 100% 30%, 100% 100%, 18% 100%, 0% 70%' }),
				at('Box', 32, L, W, 10, { headline: 'Eigene Ecken', customBorder: true, borderRadiusTopLeft: 30, borderRadiusTopRight: 0, borderRadiusBottomRight: 30, borderRadiusBottomLeft: 0 }),
				at('Box', 32, R, W, 10, { showHeader: false }),
				at('Label', 32, R, W, 10, { label: 'Ohne Kopfzeile', size: 12, color: 'var(--ui-text-muted)', textAlign: 'center' }),
				...captions(44, 'Clock · digital', 'Clock · digital, HH:mm'),
				at('Clock', 47, L, W, 7, {}),
				at('Clock', 47, R, W, 7, { format: 'HH:mm' }),
				...captions(56, 'Clock · Alarm', 'Clock · Alarm, HH:mm'),
				at('Clock', 59, L, W, 7, { digitalStyle: 'alarm' }),
				at('Clock', 59, R, W, 7, { digitalStyle: 'alarm', format: 'HH:mm' }),
				...captions(68, 'Clock · analog', 'Clock · analog, ohne Ziffern'),
				at('Clock', 71, L, W, 22, { style: 'analog' }),
				at('Clock', 71, R, W, 22, { style: 'analog', showTicks: false, format: 'HH:mm' }),
				...captions(95, 'Line · horizontal', 'Line · vertikal'),
				at('Line', 98, L, W, 10, { orientation: 'horizontal', height: 3 }),
				at('Line', 98, R, W, 10, { height: 3 }),
				...captions(110, 'Line · gebogen', 'Line · gedreht'),
				at('Line', 113, L, W, 10, { orientation: 'horizontal', height: 3, curvePercentage: 50 }),
				at('Line', 113, R, W, 10, { orientation: 'horizontal', height: 3, rotation: -15 }),

				heading('Buttons', 127),
				...captions(133, 'Button', 'Button · nur Icon'),
				at('Button', 136, L, W, 7, { device: 'Demo_Light', label: 'Licht', iconOn: 'lightbulb', iconOff: 'lightbulb' }),
				at('Button', 136, R, W, 7, { device: 'Demo_Plug', iconOnly: true, iconOn: 'power', iconOff: 'power' }),
				...captions(145, 'Button Menu', 'Button Menu · nur Icon'),
				at('Button Menu', 148, L, W, 7, { room: 'Wohnzimmer', label: 'Wohnzimmer', icon: 'home' }),
				at('Button Menu', 148, R, W, 7, { room: 'Küche', iconOnly: true, icon: 'cafe' }),
				...captions(157, 'Button Multistate', 'Button Multistate · nur Icon'),
				at('Button Multistate', 160, L, W, 7, { device: 'Demo_Mode', label: 'Modus', getOn: 'auto,eco,off', setOn: 'auto,eco,off', icons: ['thermometer-half', 'leaf', 'power'] }),
				at('Button Multistate', 160, R, W, 7, { device: 'Demo_Mode', iconOnly: true, getOn: 'auto,eco,off', setOn: 'auto,eco,off', icons: ['thermometer-half', 'leaf', 'power'] }),
				...captions(169, 'Circle Menu · rechts', 'Circle Menu · links, Icons'),
				front(at('Circle Menu', 172, L, 14, 8, { device: 'Demo_Mode', values: 'auto,eco,off', expandStyle: 'right', icon: 'options' })),
				front(at('Circle Menu', 172, 82, 14, 8, { device: 'Demo_Mode', values: 'auto,eco,off', expandStyle: 'left', icon: 'options', useIcons: true, icons: ['thermometer-half', 'leaf', 'power'] })),
				...captions(182, 'Circle Menu · oben', 'Circle Menu · Kreis'),
				front(at('Circle Menu', 185, L, 14, 8, { device: 'Demo_Mode', values: 'auto,eco,off', icon: 'options' })),
				front(at('Circle Menu', 185, R, 14, 8, { device: 'Demo_Mode', values: 'auto,eco,off', expandStyle: 'circle', icon: 'options' })),
				at('Switch', 195, L, F, 7, { device: 'Demo_Light', customLabels: true, label: 'Toggle outline', info: 'Switch · Standard' }),
				at('Switch', 203, L, F, 7, { device: 'Demo_Light', style: 'toggle', customLabels: true, label: 'Toggle', info: 'Switch · schmale Spur' }),
				caption('Switch · ohne eigene Beschriftung (Gerätename)', 211),
				at('Switch', 214, L, F, 7, { device: 'Demo_Plug' }),

				heading('Auswahl', 225),
				caption('Color Picker · im Raum, mit Favoriten', 231),
				at('Color Picker', 234, L, F, 36, { device: 'Demo_Color', reading: 'RGB', setReading: 'RGB' }),
				...captions(272, 'Color Picker · Popup', 'Popup · ohne Favoriten'),
				at('Color Picker', 275, L, W, 7, { device: 'Demo_Color', reading: 'RGB', setReading: 'RGB', usePopup: true, headline: 'Farbe' }),
				at('Color Picker', 275, R, W, 7, { device: 'Demo_Color', reading: 'RGB', setReading: 'RGB', usePopup: true, headline: 'Farbe', showFavMenu: false }),
				caption('Input', 284),
				at('Input', 287, L, F, 7, { device: 'Demo_Media', setReading: 'input' }),
				caption('Input · mit Favoriten', 296),
				at('Input', 299, L, F, 7, { device: 'Demo_Media', setReading: 'input', showFavorites: true }),
				caption('Select · eigene Liste mit Alias', 308),
				at('Select', 311, L, F, 7, { device: 'Demo_Media', reading: 'input', setReading: 'input', items: 'hdmi1,hdmi2,tv,radio', alias: 'HDMI 1,HDMI 2,Fernsehen,Radio' }),
				caption('Select · Liste aus einem Reading', 320),
				at('Select', 323, L, F, 7, { device: 'Demo_Media', reading: 'input', setReading: 'input', options: 'inputs' }),
				at('Time Picker', 332, L, F, 7, { device: 'Demo_Timer', reading: 'on-time', setReading: 'on-time', customLabels: true, label: 'Time Picker', info: 'mit eigener Beschriftung' }),
				caption('Time Picker · Zifferblatt, Gerätename', 340),
				at('Time Picker', 343, L, F, 7, { device: 'Demo_Timer', reading: 'off-time', setReading: 'off-time', pickerStyle: 'dial' }),

				heading('Slider', 354),
				...captions(360, 'Circle Slider', 'Circle Slider · Halbkreis'),
				at('Circle Slider', 363, L, W, 24, { device: 'Demo_Dimmer', reading: 'pct', setReading: 'pct', label: 'Licht', labelExtension: '%', step: 1 }),
				at('Circle Slider', 363, R, W, 24, { device: 'Demo_Dimmer', reading: 'volume', setReading: 'volume', label: 'Lautstärke', step: 1, bottomAngle: 180, arcThickness: 10, thumbRadius: 12 }),
				caption('Slider', 389),
				at('Slider', 392, L, F, 6, { device: 'Demo_Dimmer', reading: 'blinds', setReading: 'blinds', labelExtension: '%' }),
				caption('Slider · Wert im Regler', 400),
				at('Slider', 403, L, F, 6, { device: 'Demo_Dimmer', reading: 'brightness', setReading: 'brightness', labelExtension: '%', showValueInThumb: true, thumbWidth: 46, thumbHeight: 26 }),
				caption('Slider · Box', 411),
				at('Slider', 414, L, F, 7, { device: 'Demo_Dimmer', reading: 'volume', setReading: 'volume', sliderType: 'box' }),
				caption('Slider · iOS', 423),
				at('Slider', 426, L, F, 7, { device: 'Demo_Dimmer', reading: 'pct', setReading: 'pct', sliderType: 'ios-slider' }),
				...captions(435, 'Slider · vertikal', 'Slider · iOS, vertikal'),
				at('Slider', 438, L, W, 20, { device: 'Demo_Dimmer', reading: 'level', setReading: 'level', orientation: 'vertical' }),
				at('Slider', 438, 63, 21, 20, { device: 'Demo_Dimmer', reading: 'level', setReading: 'level', orientation: 'vertical', sliderType: 'ios-slider', sliderIcon: 'sunny' }),
				...captions(460, 'Thermostat', 'Thermostat · Tick'),
				at('Thermostat', 463, L, W, 24, { device: 'Demo_Climate', reading: 'desired-temp', setReading: 'desired-temp', displayReading: 'measured-temp', min: 5, max: 30, steps: 0.5 }),
				at('Thermostat', 463, R, W, 24, { device: 'Demo_Climate', reading: 'bath', setReading: 'bath', displayReading: 'bath-measured', min: 5, max: 30, steps: 0.5, sliderType: 'tick', alias: 'Bad' }),

				heading('Wetter', 491),
				caption('Weather · Details', 497),
				at('Weather', 500, L, F, 34, { device: 'WetterProplanta' }),
				caption('Weather · Karten', 536),
				at('Weather', 539, L, F, 28, { device: 'WetterProplanta', displayType: 'cards' }),
				caption('Weather · nur Temperatur', 569),
				at('Weather', 572, L, F, 24, { device: 'WetterProplanta', displayType: 'only-temp' }),
				caption('Weather · nur Regen', 598),
				at('Weather', 601, L, F, 24, { device: 'WetterProplanta', displayType: 'only-rain' }),
				caption('Weather · nur Wind', 627),
				at('Weather', 630, L, F, 24, { device: 'WetterProplanta', displayType: 'only-wind' }),

				heading('Grafik', 658),
				caption('Html · eigenes HTML', 664),
				at('Html', 667, L, F, 7, { rawHtml: '<div style="display:flex;align-items:center;gap:10px;height:100%"><span style="padding:4px 10px;border-radius:999px;background:var(--ui-primary);color:var(--fn-on-primary);font-size:12px;font-weight:600">NEU</span><span>Eigenes <b>HTML</b> mit <i>Stil</i></span></div>' }),
				caption('Html · aus einem Reading, zentriert und fett', 676),
				at('Html', 679, L, F, 6, { device: 'Demo_Media', reading: 'html', customTextProperties: true, textStyle: 'bold', textAlign: 'center' }),
				caption('Icon', 687),
				at('Icon', 690, L, 12, 6, { device: 'Demo_Light', iconOn: 'lightbulb', iconOff: 'lightbulb' }),
				at('Label', 690, 18, 31, 6, { label: 'An', size: 15 }),
				at('Icon', 690, R, 12, 6, { device: 'Demo_Plug', iconOn: 'power', iconOff: 'power' }),
				at('Label', 690, 65, 31, 6, { label: 'Aus', size: 15 }),
				at('Icon', 698, L, 12, 6, { device: 'Demo_Sensor', getOn: 'ok', iconOn: 'water', iconOff: 'water', showIndicator: true, indicatorReading: 'humidity' }),
				at('Label', 698, 18, 31, 6, { label: 'Mit Anzeige', size: 15 }),
				at('Icon', 698, R, 12, 6, { device: 'Demo_Sensor', reading: 'co2', max: '1000', iconOn: 'leaf', iconOff: 'leaf' }),
				at('Label', 698, 65, 31, 6, { label: 'Über Max', size: 15 }),
				at('Icon', 706, L, 12, 6, { iconOn: 'play', iconOff: 'play', rotation: -90 }),
				at('Label', 706, 18, 31, 6, { label: 'Gedreht', size: 15 }),
				at('Icon', 706, R, 12, 6, { device: 'Demo_Sensor', getOn: 'ok', iconOn: 'thermometer-half', iconOff: 'thermometer-half', showIndicator: true, indicatorReading: 'temperature', indicatorPosition: 'bottom-left' }),
				at('Label', 706, 65, 31, 6, { label: 'Unten links', size: 15 }),
				...captions(715, 'IFrame · mit Rahmen', 'IFrame · ohne Rahmen'),
				at('IFrame', 718, L, W, 14, { url: iframe('FHEM') }),
				at('IFrame', 718, R, W, 14, { url: iframe('Native'), showBorder: false }),
				...captions(734, 'Image · aus einem Reading', 'Image · Platzhalter'),
				at('Image', 737, L, W, 14, { device: 'Demo_Media', reading: 'cover' }),
				at('Image', 737, R, W, 14, {}),
				...captions(753, 'Label · Reading mit Einheit', 'Label · Alias (ok → Voll)'),
				at('Label', 756, L, W, 7, { device: 'Demo_Sensor', reading: 'temperature', labelExtension: '°C', size: 30 }),
				at('Label', 756, R, W, 7, { device: 'Demo_Sensor', reading: 'battery', useAlias: true, items: 'ok,low', alias: 'Voll,Leer', size: 17 }),
				...captions(765, 'Label · über Max', 'Label · gedreht'),
				at('Label', 768, L, W, 7, { device: 'Demo_Sensor', reading: 'co2', labelExtension: ' ppm', useMinMax: true, min: 400, max: 1000, size: 24 }),
				at('Label', 768, R, W, 7, { label: 'Schräg', size: 20, textAlign: 'center', rotation: -8 }),
				caption('Label · Schriftstile', 777),
				at('Label', 780, L, W, 5, { label: 'Dünn', size: 20, textStyle: 'thin' }),
				at('Label', 780, R, W, 5, { label: 'Kursiv', size: 20, textStyle: 'italic' }),
				at('Label', 785, L, W, 5, { label: 'Fett', size: 20, textStyle: 'bold' }),
				at('Label', 785, R, W, 5, { label: 'Fett kursiv', size: 20, textStyle: 'bold-italic' }),
				caption('Label · Ausrichtung', 792),
				at('Box', 795, L, F, 16, { showHeader: false }),
				at('Label', 796, 8, 84, 4, { label: 'Links', size: 15 }),
				at('Label', 801, 8, 84, 4, { label: 'Mitte', size: 15, textAlign: 'center' }),
				at('Label', 806, 8, 84, 4, { label: 'Rechts', size: 15, textAlign: 'right' }),
				caption('Table · alle Readings', 813),
				at('Table', 816, L, F, 24, { device: 'Demo_Sensor' }),
				caption('Table · Auswahl mit Zeit', 842),
				at('Table', 845, L, F, 20, { device: 'Demo_Sensor', showAllReadings: false, readingValues: 'temperature,humidity', showTime: true }),

				heading('Container', 869),
				at('Box Container', 875, L, F, 16, { headline: 'Box Container' }, [
					container('box-container', [at('Switch', 10, 5, 90, 80, { device: 'Demo_Light', customLabels: true, label: 'Licht', info: 'im Container' })]),
				]),
				at('Box Container', 893, L, F, 10, { showHeader: false }, [
					container('box-container-plain', [
						at('Icon', 25, 5, 12, 50, { device: 'Demo_Light', iconOn: 'lightbulb', iconOff: 'lightbulb' }),
						at('Label', 10, 22, 73, 80, { label: 'Box Container ohne Kopfzeile', size: 15 }),
					]),
				]),
				...captions(905, 'Popup', 'Picker · mit Gerät (an)'),
				at('Popup', 908, L, W, 9, { headline: 'Sensor', iconOn: 'information-circle', iconOff: 'information-circle', width: 80, height: 50 }, [
					container('popup-sensor', [at('Table', 4, 4, 92, 92, { device: 'Demo_Sensor', showTime: true })]),
				]),
				at('Picker', 908, R, W, 9, { headline: 'Licht', device: 'Demo_Light', getOn: 'on', iconOn: 'lightbulb', iconOff: 'lightbulb', height: 50 }, [
					container('picker-light', [
						at('Switch', 8, 4, 92, 18, { device: 'Demo_Light', customLabels: true, label: 'Licht' }),
						at('Slider', 36, 4, 92, 16, { device: 'Demo_Dimmer', reading: 'pct', setReading: 'pct', sliderType: 'ios-slider' }),
					]),
				]),
				caption('Swiper · horizontal, drei Seiten', 919),
				at('Swiper', 922, L, F, 18, { headline: 'Swiper' }, ['eins', 'zwei', 'drei'].map((page, n) => container(`swiper-${page}`, [
					at('Label', 10, 6, 88, 70, { label: `Seite ${n + 1} – wischen`, size: 20, textAlign: 'center' }),
				]))),
				caption('Swiper · vertikal, ohne Kopfzeile', 942),
				at('Swiper', 945, L, F, 14, { showHeader: false, orientation: 'vertical', containerPages: 2 }, ['oben', 'unten'].map((page, n) => container(`swiper-${page}`, [
					at('Label', 10, 6, 80, 80, { label: `Seite ${n + 1} – nach oben wischen`, size: 17, textAlign: 'center' }),
				]))),
				...(['top', 'bottom', 'left', 'right'] as const).flatMap((tabPosition, n) => {
					const top = 961 + Math.floor(n / 2) * 27, left = n % 2 ? R : L;
					return [
						caption(`Tabs · ${{ top: 'oben', bottom: 'unten', left: 'links', right: 'rechts' }[tabPosition]}`, top, left, W),
						at('Tabs', top + 3, left, W, 22, { tabPosition, containerPages: 2, icons: ['lightbulb', 'sunny'] }, ['licht', 'sonne'].map((page, tab) => container(`tabs-${tabPosition}-${page}`, [
							at('Label', 10, 5, 90, 80, { label: `Tab ${tab + 1}`, size: 17, textAlign: 'center' }),
						]))),
					];
				}),
			],
		},
	];
}

/** A client on the fake FHEM, ready for provideConnection(). */
export function createDemoClient(): FhemClient {
	return new FhemClient({ profiles: [demoProfile], socket: createDemoSocket(demoDevices()) });
}
