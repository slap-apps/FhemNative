import type { ConnectionProfile, SharedConfigSettings } from '@org/fhem';

// The settings, kept per device. Prefixed: the FHEM bundle shares localStorage with every other page FHEMWEB serves.
const key = (name: string) => `fhemnative.${name}`;

export const defaultProfile = (): ConnectionProfile => ({ IP: '', PORT: '8083', WSS: false, type: 'fhemweb', basicAuth: false, USER: '', PASSW: '' });

export const useSettings = createSharedComposable(() => ({
	// shortcut: basic-auth passwords sit in localStorage as plain text; encrypt if accounts come
	profiles: useLocalStorage<ConnectionProfile[]>(key('connectionProfiles'), []),
	allowToasts: useLocalStorage(key('allowToasts'), false),
	allowEditing: useLocalStorage(key('allowEditing'), true),
	grid: useLocalStorage(key('grid'), { enabled: true, gridSize: 20 }),
	// how rooms are reached: the dock at the bottom, or the side menu from the right
	navigation: useLocalStorage<'dock' | 'menu'>(key('navigation'), 'dock'),
	sharedConfig: useLocalStorage<SharedConfigSettings>(key('sharedConfig'), { enabled: false, device: '', reading: '' }),
	informedVersion: useLocalStorage(key('informedVersion'), ''),
}));
