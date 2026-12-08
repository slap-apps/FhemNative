import type { ComponentSettings } from './_types';

export type { ComponentSettings } from './_types';

// every fhem-*.ts here, by the name rooms store ('Switch', 'Color Picker', …)
const files = import.meta.glob<ComponentSettings>('./fhem-*.ts', { eager: true, import: 'Settings' });
export const definitions: Record<string, ComponentSettings> = Object.fromEntries(Object.values(files).map((settings) => [settings.name, settings]));

/** A definition's inputs as one flat object of defaults, the way rooms store inputs (old flattenComponentConfig). */
export function defaultInputs(settings: ComponentSettings): Record<string, unknown> {
	const flat: Record<string, unknown> = {};
	for (const group of Object.values(settings.inputs)) {
		for (const [key, entry] of Object.entries(group ?? {})) {
			flat[key] = entry !== null && typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry ? entry.value : entry;
		}
	}
	return flat;
}
