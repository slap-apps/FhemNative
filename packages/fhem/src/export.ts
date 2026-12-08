import type { FhemComponentSettings, Room } from './types';

// The old app's export files: the way users carry their rooms over from the store apps (MIGRATION.md, compatibility).
// `{ type, versionCode, data }`, named FhemNative-Export-<RoomSettings|ComponentSettings>-<date>.json.

export type ExportFile =
	| { type: 'Rooms'; versionCode: string; data: Room[] }
	| { type: 'Components'; versionCode: string; data: FhemComponentSettings[] };

export function createExport<T extends ExportFile['type']>(type: T, versionCode: string, data: Extract<ExportFile, { type: T }>['data']): ExportFile {
	return { type, versionCode, data } as ExportFile;
}

export function exportFileName(type: ExportFile['type'], date = new Date()): string {
	const day = date.toISOString().slice(0, 10);
	return `FhemNative-Export-${type === 'Rooms' ? 'RoomSettings' : 'ComponentSettings'}-${day}.json`;
}

/** The export in a file's text, or why it isn't one: 'invalid' (not an export at all) or 'wrong-type' (the other kind). */
export function parseExport<T extends ExportFile['type']>(text: string, type: T): Extract<ExportFile, { type: T }> | 'invalid' | 'wrong-type' {
	let file: Partial<ExportFile> | null;
	try {
		file = JSON.parse(text);
	} catch {
		return 'invalid';
	}
	if (!file || typeof file !== 'object' || !file.type || !file.versionCode || !Array.isArray(file.data)) return 'invalid';
	if (file.type !== type) return 'wrong-type';
	return file as Extract<ExportFile, { type: T }>;
}
