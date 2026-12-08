import type { Reading, ReadingValue } from './types';

/**
 * A reading's raw text as the value components work with, as the old app did: canonical JSON becomes its value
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

/** FHEM's time format, `2026-12-08 14:03:00`, for readings changed without a time from FHEM. */
export function fhemTime(date = new Date()): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}
