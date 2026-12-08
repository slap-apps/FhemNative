import type { ComponentSettings } from '../definitions';

// The component sheet's helpers (old component creator): the catalogue, when an input applies, the new size.

/** The old catalogue (legacy app-config ComponentCategories) by stored name; Grouper only comes from grouping. */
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
 * Whether an input applies (old checkForHideSetting): every input it depends on has the given value, or one of the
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
