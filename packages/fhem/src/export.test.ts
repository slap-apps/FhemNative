import { describe, expect, it } from 'vitest';
import { createExport, exportFileName, parseExport } from './export';

const room = { ID: 0, UID: '_s01tz3k9x', name: 'Home', icon: 'home', components: [] };

describe('export files', () => {
	it('reads what it writes, and old exports as they were', () => {
		const text = JSON.stringify(createExport('Rooms', '5.0.0', [room]));
		expect(parseExport(text, 'Rooms')).toEqual({ type: 'Rooms', versionCode: '5.0.0', data: [room] });
		// an export as version 4.3.8 wrote it
		const old = '{"type":"Rooms","versionCode":"4.3.8","data":[{"ID":0,"UID":"_s01tz3k9x","name":"Home","icon":"home","components":[]}]}';
		expect(parseExport(old, 'Rooms')).toEqual({ type: 'Rooms', versionCode: '4.3.8', data: [room] });
	});

	it('tells a wrong kind from no export at all', () => {
		expect(parseExport(JSON.stringify(createExport('Components', '5.0.0', [])), 'Rooms')).toBe('wrong-type');
		for (const bad of ['', 'nope', '[]', '{"type":"Rooms","data":[]}', '{"type":"Rooms","versionCode":"1","data":{}}']) {
			expect(parseExport(bad, 'Rooms')).toBe('invalid');
		}
	});

	it('names files by type and date', () => {
		expect(exportFileName('Rooms', new Date('2026-12-08T10:00:00Z'))).toBe('FhemNative-Export-RoomSettings-2026-12-08.json');
		expect(exportFileName('Components', new Date('2026-12-08T10:00:00Z'))).toBe('FhemNative-Export-ComponentSettings-2026-12-08.json');
	});
});
