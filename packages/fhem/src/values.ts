import type { Reading, ReadingValue } from './types';

/**
 * A reading's raw text as the value components work with: canonical JSON becomes its value
 * ("12" → 12, "true" → true, a JSON object → the object), anything else stays text ("012", "1.50", "on").
 */
export function parseValue(value: unknown): ReadingValue {
	if (typeof value !== 'string') return (value ?? null) as ReadingValue;
	if (value === '') return value;
	try {
		const parsed = JSON.parse(value) as ReadingValue;
		return JSON.stringify(parsed) === value ? parsed : value;
	} catch {
		// not JSON: numbers like ".5" still count, text with a leading zero or letters stays text
		if (value.startsWith('0') || /[a-zA-Z]/.test(value) || isNaN(Number(value))) return value;
		return parseFloat(value);
	}
}

/** FHEM's `{ name: { Value, Time } }` reading lists. */
export function parseReadings(raw: unknown): Record<string, Reading> {
	const readings: Record<string, Reading> = {};
	for (const [name, reading] of Object.entries((raw ?? {}) as Record<string, { Value?: unknown; Time?: unknown }>)) {
		readings[name] = { Value: parseValue(reading?.Value), Time: String(reading?.Time ?? '') };
	}
	return readings;
}

// FHEMWEB's widget words: `dim:slider,0,1,100` is a slider, not a list of values (FHEMWEB/fhemweb_*.js)
const widgets = /^(noArg|slider|colorpicker|textField(-long)?|time|knob|multiple(-strict)?|selectnumbers|sortable(-strict|-given)?|uzsu|bitfield|widgetList|datetime|icon[A-Z]\w*)$/;

/**
 * A device's set list, the commands `set <device> ?` offers, by command with its values ([] when it takes none or a
 * widget's input). From jsonlist2's `PossibleSets` text ("on:noArg off dim:slider,0,1,100 input:hdmi1,hdmi2") or
 * the websocket module's `sets` object ({ on: null, input: ['hdmi1', 'hdmi2'] }).
 */
export function parseSets(raw: unknown): Record<string, string[]> {
	const entries: Array<[string, string[]]> =
		typeof raw === 'string'
			? raw.split(/\s+/).filter(Boolean).map((part) => {
					const colon = part.indexOf(':');
					return colon < 0 ? [part, []] : [part.slice(0, colon), part.slice(colon + 1).split(',')];
				})
			: Object.entries((raw ?? {}) as Record<string, unknown>).map(([name, values]) => [name, Array.isArray(values) ? values.map(String) : []]);
	return Object.fromEntries(entries.filter(([name]) => name && name !== '?').map(([name, values]) => [name, widgets.test(values[0] ?? '') ? [] : values.filter(Boolean)]));
}

/** FHEM's time format, `2026-12-08 14:03:00`, for readings changed without a time from FHEM. */
export function fhemTime(date = new Date()): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}
