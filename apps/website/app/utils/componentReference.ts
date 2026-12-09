import type { FhemComponentSettings } from '@org/fhem';
import { type ComponentSettings, definitions } from '@org/rooms/definitions';

// The component reference (/components): built from the definitions and texts in @org/rooms, previews from the demo
// room that shows every component in its variations.

/** 'Button Menu' → 'button-menu' */
export const componentSlug = (name: string) => name.toLowerCase().replace(/ /g, '-');
export const componentBySlug = (slug: string) => Object.keys(definitions).find((name) => componentSlug(name) === slug);

/**
 * The demo's examples of a component, as stored in its rooms (positions in percent of a phone-sized room). The room
 * that shows every component in its variations comes first.
 */
export function examplesOf(name: string, limit = 6): FhemComponentSettings[] {
	const rooms = demoRooms().sort((a, b) => Number(b.UID === 'demo-components') - Number(a.UID === 'demo-components'));
	const all = rooms.flatMap((room) => room.components);
	return all.filter((c) => c.name === name).slice(0, limit);
}

/** a stored example's size in px in a phone-sized room (the demo rooms are laid out for one) */
export const exampleSize = (c: FhemComponentSettings) => ({
	width: Math.round(percent(c.position.width) * 3.8),
	height: Math.round(percent(c.position.height) * 7.2),
});

export interface ReferenceEntry { group: string, key: string, fallback: unknown, choices?: string[], dependsOn?: { group: string, key: string, value: unknown }[] }

/** a definition's inputs by the editor's form sections, the corners as one entry */
export function referenceSections(settings: ComponentSettings) {
	const entries: ReferenceEntry[] = [];
	for (const [group, inputs] of Object.entries(settings.inputs)) {
		for (const [key, entry] of Object.entries(inputs ?? {})) {
			if (cornerKeys.includes(key) && key !== 'borderRadius') continue;
			const object = entry !== null && typeof entry === 'object' && !Array.isArray(entry);
			// the corners are one entry, edited together: no dependency on their own switch
			const dependency = key === 'borderRadius' ? undefined : settings.dependencies?.[`${group}.${key}`];
			entries.push({
				group, key,
				fallback: object && 'value' in entry ? entry.value : entry,
				...(object && Array.isArray(entry.items) && { choices: entry.items }),
				...(dependency && { dependsOn: dependency.dependOn.map((path, n) => ({ group: path.split('.')[0]!, key: path.split('.')[1]!, value: dependency.value[n] })) }),
			});
		}
	}
	return formSections
		.map((section) => ({ key: section.key, entries: entries.filter((e) => (sectionOverrides[e.key] ?? formSections.find((s) => (s.groups as readonly string[]).includes(e.group))?.key) === section.key) }))
		.filter((section) => section.entries.length);
}

/**
 * The dependencies as subway lines through the settings list: every value of a setting that shows other settings is a
 * line. It starts at that setting (its station) and stops at each setting it shows; a setting with two conditions sits
 * on two lines. Lines that don't overlap share a track, so the gutter stays narrow.
 */
export interface ReferenceLine { id: string, group: string, key: string, value: unknown, start: number, stops: number[], from: number, to: number, track: number, color: string }
export type ReferenceRow = { section: string } | { entry: ReferenceEntry };

// distinct in both modes, none of them the theme's primary
const lineColors = ['#8b5cf6', '#14b8a6', '#ec4899', '#0ea5e9', '#eab308', '#84cc16', '#f43f5e', '#a855f7', '#06b6d4', '#f59e0b'];

export function referenceMap(sections: ReturnType<typeof referenceSections>) {
	const rows: ReferenceRow[] = sections.flatMap((s) => [{ section: s.key }, ...s.entries.map((entry) => ({ entry }))]);
	const index = (group: string, key: string) => rows.findIndex((r) => 'entry' in r && r.entry.group === group && r.entry.key === key);
	const found = new Map<string, Omit<ReferenceLine, 'from' | 'to' | 'track' | 'color'>>();
	rows.forEach((row, i) => {
		if (!('entry' in row)) return;
		for (const d of row.entry.dependsOn ?? []) {
			const start = index(d.group, d.key);
			// a condition on a setting the reference doesn't list (the corners' own switch)
			if (start < 0) continue;
			for (const value of [d.value].flat()) {
				const id = `${d.group}.${d.key}=${String(value)}`;
				const line = found.get(id) ?? { id, group: d.group, key: d.key, value, start, stops: [] };
				line.stops.push(i);
				found.set(id, line);
			}
		}
	});
	const lines: ReferenceLine[] = [...found.values()]
		.map((l) => ({ ...l, from: Math.min(l.start, ...l.stops), to: Math.max(l.start, ...l.stops), track: 0, color: '' }))
		.sort((a, b) => a.start - b.start || a.from - b.from);
	const ends: number[] = [];
	lines.forEach((line, n) => {
		const free = ends.findIndex((end) => end < line.from);
		line.track = free < 0 ? ends.length : free;
		ends[line.track] = line.to;
		line.color = lineColors[n % lineColors.length]!;
	});
	return { rows, lines, tracks: ends.length };
}
