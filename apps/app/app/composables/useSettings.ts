import type { ConnectionProfile, SharedConfigSettings } from '@org/fhem';

// The old app's settings with their old shapes and defaults (legacy/libs/app-config/properties.ts). Prefixed: the FHEM
// bundle shares localStorage with every other page FHEMWEB serves.
const key = (name: string) => `fhemnative.${name}`;

export const defaultProfile = (): ConnectionProfile => ({ IP: '', PORT: '8083', WSS: false, type: 'fhemweb', basicAuth: false, USER: '', PASSW: '' });

export const useSettings = createSharedComposable(() => ({
	// shortcut: basic-auth passwords sit in localStorage like the old app kept them in its storage; encrypt if accounts come
	profiles: useLocalStorage<ConnectionProfile[]>(key('connectionProfiles'), []),
	allowToasts: useLocalStorage(key('allowToasts'), false),
	allowEditing: useLocalStorage(key('allowEditing'), true),
	grid: useLocalStorage(key('grid'), { enabled: true, gridSize: 20 }),
	sharedConfig: useLocalStorage<SharedConfigSettings>(key('sharedConfig'), { enabled: false, device: '', reading: '' }),
	informedVersion: useLocalStorage(key('informedVersion'), ''),
}));
