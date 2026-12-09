import type { ComponentSettings } from '../definitions';

// The component sheet's helpers: the catalogue, when an input applies, the new size.

/** The catalogue by stored name; Grouper only comes from grouping. */
export const componentCategories: Record<string, string[]> = {
	OBJECTS: ['Box', 'Clock', 'Line'],
	BUTTONS: ['Button', 'Button Menu', 'Button Multistate', 'Circle Menu', 'Switch'],
	PICKER: ['Color Picker', 'Input', 'Select', 'Time Picker'],
	SLIDER: ['Circle Slider', 'Slider', 'Thermostat'],
	CHARTS: ['Weather'],
	GRAPHICS: ['Html', 'Icon', 'IFrame', 'Image', 'Label', 'Table'],
	CONTAINERS: ['Box Container', 'Picker', 'Popup', 'Swiper', 'Tabs'],
};

/** A component's texts in components.<de|en>.json: `components.<name without spaces>` (vue-i18n paths end at spaces). */
export const componentTextKey = (name: string) => `components.${name.replace(/ /g, '')}`;

/**
 * Whether an input applies: every input it depends on has the given value, or one of the
 * given values when that is a list. Inputs are flat, so 'bool.showHeader' is inputs.showHeader.
 */
export function inputShown(settings: ComponentSettings, group: string, key: string, inputs: Record<string, unknown>): boolean {
	const dependency = settings.dependencies?.[`${group}.${key}`];
	if (!dependency) return true;
	return dependency.dependOn.every((path, n) => {
		const value = inputs[path.slice(path.indexOf('.') + 1)];
		const wanted = dependency.value[n];
		return Array.isArray(wanted) ? wanted.includes(value as string) : value === wanted;
	});
}

/** A new component's size: the definition's minimum (px) in percent of its container on screen, else 10%. */
export function newComponentSize(settings: ComponentSettings, container: string): { width: number, height: number } {
	const box = document.querySelector(`[data-container="${CSS.escape(container)}"]`)?.getBoundingClientRect();
	if (!box?.width || !box.height) return { width: 10, height: 10 };
	return {
		width: Math.min(100, (settings.dimensions.minX / box.width) * 100),
		height: Math.min(100, (settings.dimensions.minY / box.height) * 100),
	};
}

/**
 * How the settings form is laid out: by the definitions' input groups, so a new component needs nothing here.
 * - `main`: what the component shows and which device it talks to; open.
 * - `options`: the switches (bool); open.
 * - `look`: colours and corners; folded, since most rooms keep the theme's.
 * To move a single input to another section, add it to `sectionOverrides` (key → section).
 */
export const formSections = [
	{ key: 'main', groups: ['data', 'arr_data', 'icon', 'arr_icon'], open: true },
	{ key: 'options', groups: ['bool'], open: true },
	{ key: 'look', groups: ['style', 'arr_style', 'arr_style_grad'], open: false },
] as const;
export type FormSection = (typeof formSections)[number]['key'];
export const sectionOverrides: Record<string, FormSection> = {};

/** The corner inputs: edited together by CornerEditor (in `look`), never as single fields. */
export const cornerKeys = ['borderRadius', 'customBorder', 'borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomRight', 'borderRadiusBottomLeft'];

/**
 * Limits for number inputs by key (definitions only give a default). Not listed: no limits, step 1, or the default's
 * own precision (0.1 → step 0.1).
 */
export const numberLimits: Record<string, { min?: number, max?: number, step?: number }> = {
	threshold: { min: 0 },
	rotation: { min: -360, max: 360, step: 5 },
	containerPages: { min: 1, max: 12 },
	steps: { min: 0.01 },
	step: { min: 0.01 },
	updateInterval: { min: 100, step: 100 },
	curvePercentage: { min: -100, max: 100 },
	bottomAngle: { min: 0, max: 360, step: 5 },
	labelTopPos: { min: 0, max: 100 },
	labelLeftPos: { min: 0, max: 100 },
	maxHours: { min: 1, max: 24 },
	maxMinutes: { min: 1, max: 60 },
	popupWidth: { min: 10, max: 100 },
	popupHeight: { min: 10, max: 100 },
	iconSize: { min: 4, max: 200 },
	textSize: { min: 4, max: 200 },
	size: { min: 4, max: 200 },
	arcThickness: { min: 1, max: 60 },
};
export function numberInput(key: string, fallback: number) {
	const step = Number.isInteger(fallback) ? 1 : 10 ** -(String(fallback).split('.')[1]?.length ?? 0);
	return { step, ...numberLimits[key] };
}

/**
 * Inputs that name something of the component's FHEM device, and the help the form gives them (key → kind):
 * - `device`: the device browser (FHEM's devices by room) next to the field.
 * - `reading`: suggests the device's readings with their values; free text still works.
 * - `get`: chips with values `reading` can have, its current value marked (compared against the reading).
 * - `set`: chips with the device's set commands (`set <device> ?`); with a `setReading` that has values (input:hdmi1,…),
 *   those values instead, since the component then sends `set <device> <setReading> <value>`.
 * A key not listed is a plain field. New component inputs only need a line here.
 */
export const deviceFields: Record<string, 'device' | 'reading' | 'get' | 'set'> = {
	device: 'device',
	reading: 'reading',
	displayReading: 'reading',
	indicatorReading: 'reading',
	pageIndexReading: 'reading',
	getOn: 'get',
	getOff: 'get',
	setOn: 'set',
	setOff: 'set',
	setReading: 'set',
};
