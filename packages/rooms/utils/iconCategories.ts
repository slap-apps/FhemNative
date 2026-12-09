import { iconNames } from './icons';

// Topics for the icon picker.
// Every name in iconNames sits in exactly one category, checked below in development.
const knx = (prefix: string) => Object.keys(iconNames).filter((name) => name.startsWith(prefix));

export const iconCategories: Record<string, string[]> = {
	living: [
		'home', 'bed', 'cafe', 'beer', 'basket', 'shower', 'faucet', 'tint', 'water', 'swimming-pool',
		'flower', 'leaf', 'seedling', 'bonfire', 'dog', 'paw', 'bone',
	],
	energy: ['lightbulb', 'power', 'plug', 'solar-panel', 'battery-charging', 'battery-dead', 'battery-full', 'toggle'],
	climate: [
		'sunny', 'partly-sunny', 'cloudy', 'cloudy-night', 'moon', 'rainy', 'thunderstorm', 'snow', 'fan',
		'thermometer-empty', 'thermometer-half', 'thermometer-full', 'temperature-low', 'temperature-high',
	],
	media: [
		'play', 'pause', 'square', 'play-back', 'play-forward', 'play-skip-back', 'play-skip-forward', 'shuffle', 'repeat',
		'volume-high', 'volume-medium', 'volume-low', 'volume-mute', 'volume-off', 'radio', 'camera', 'images',
	],
	devices: ['desktop', 'logo-windows', 'call', 'keypad', 'cog', 'build', 'bug'],
	windows: [
		'window-restore', 'window-open-variant', 'window-closed-variant', 'roller-shade', 'roller-shade-closed',
		'curtains', 'curtains-closed', ...knx('fts_shutter'), ...knx('fts_window'),
	],
	security: ['lock-closed', 'lock-open', 'key', 'alarm', 'door-open', 'door-closed', ...knx('fts_door')],
	controls: [
		'angle-double-up', 'angle-double-down', 'angle-double-left', 'angle-double-right', 'ellipsis-h',
		'add-circle', 'checkmark-circle', 'close-circle', 'information-circle', 'copy', 'paste', 'download',
		'file-export', 'file-import', 'object-group', 'object-ungroup', 'clipboard', 'clipboard-check',
		'clipboard-list', 'trash', 'paper-plane',
	],
	other: [
		'calendar', 'calendar-alt', 'calendar-check', 'time', 'map', 'pin', 'car', 'bicycle', 'boat', 'bus',
		'briefcase', 'book', 'person-circle', 'people-circle', 'walk',
	],
};

if (import.meta.dev) {
	const listed = Object.values(iconCategories).flat();
	console.assert(
		listed.length === new Set(listed).size && listed.length === Object.keys(iconNames).length && listed.every((name) => name in iconNames),
		'iconCategories must list every icon name exactly once',
	);
}
