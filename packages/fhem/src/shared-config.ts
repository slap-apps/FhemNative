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

/**
 * Writes the rooms into the shared-config reading, as `set <device> <reading> <json>` like the old app: the device
 * is a dummy whose readingList contains the reading.
 */
export function writeSharedConfig(client: FhemClient, settings: SharedConfigSettings, config: SharedConfig): boolean {
	if (!settings.enabled || !settings.device || !settings.reading) return false;
	return client.set(settings.device, `${settings.reading} ${JSON.stringify(config)}`);
}
