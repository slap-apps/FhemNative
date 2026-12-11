import type { FhemClient } from './client';
import type { SharedConfig, SharedConfigSettings } from './types';

/**
 * The rooms from the shared-config reading, or null if it holds none. The reading arrives already parsed when it
 * is JSON (values.ts); text is parsed here.
 */
export function parseSharedConfig(value: unknown): SharedConfig | null {
	let config = value;
	if (typeof config === 'string') {
		try {
			config = JSON.parse(config);
		} catch {
			return null;
		}
	}
	if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
	const { versionCode, rooms } = config as Partial<SharedConfig>;
	if (versionCode === undefined || !Array.isArray(rooms) || !rooms.length) return null;
	return config as SharedConfig;
}

/** UTF-8 bytes as base64, in slices: a spread of a few hundred kB would overflow the call stack. */
function base64(text: string): string {
	const bytes = new TextEncoder().encode(text);
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

/**
 * Writes the rooms into the shared-config reading (a dummy's, usually listed in its readingList), with an event, so
 * every device listening gets them. Not as `set <device> <reading> <json>`: FHEM's set magic (also in setreading)
 * replaces `[device:reading]` and runs `{(perl)}` in the value and collapses double spaces, so a label or HTML holding
 * such text broke the JSON. The JSON goes as base64, which FHEM leaves alone, and Perl decodes it (MIME::Base64 is core).
 */
export function writeSharedConfig(client: FhemClient, settings: SharedConfigSettings, config: SharedConfig): boolean {
	if (!settings.enabled || !settings.device || !settings.reading) return false;
	// the names go into Perl code: FHEM's own characters only
	if (!/^[A-Za-z0-9._]+$/.test(settings.device) || !/^[A-Za-z0-9._\-/]+$/.test(settings.reading)) return false;
	const value = base64(JSON.stringify(config));
	return client.command(
		`{ use MIME::Base64;; my $hash = $defs{'${settings.device}'};; $hash ? readingsSingleUpdate($hash, '${settings.reading}', decode_base64('${value}'), 1) : 'no device ${settings.device}' }`,
	);
}
