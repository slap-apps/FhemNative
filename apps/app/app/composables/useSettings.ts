import type { ConnectionProfile, SharedConfigSettings } from '@org/fhem';

// The settings, kept per device. Prefixed: the FHEM bundle shares localStorage with every other page FHEMWEB serves.
const key = (name: string) => `fhemnative.${name}`;

export const defaultProfile = (): ConnectionProfile => ({ IP: '', PORT: '8083', WSS: false, type: 'fhemweb', basicAuth: false, USER: '', PASSW: '' });

/**
 * A profile an https page (app.fhemnative.de) must not try: ws:// to anything but this device. Chrome's "local network"
 * permission lets such a connection through and then marks the whole page insecure, where users sign in and pay.
 */
export const insecureOnHttps = (profile: ConnectionProfile) =>
	location.protocol === 'https:' && !profile.WSS && !profile.relay && !['localhost', '127.0.0.1', '[::1]'].includes(profile.IP);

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
	// remote access through the relay, set up on this device (useRemote); null: none
	remote: useLocalStorage<RemoteAccess | null>(key('remote'), null, { serializer: { read: (v) => (v ? JSON.parse(v) : null), write: (v) => JSON.stringify(v) } }),
}));

/**
 * Remote access on this device: the relay, the FHEM instance and its end-to-end key (as FHEM's `get … key` gives it),
 * the relay module's device in FHEM, and FHEMWEB's login (from the profile it was set up with).
 * shortcut: the key sits in localStorage like the profiles' passwords; whoever reads this device's storage has it
 */
export type RemoteAccess = { url: string, instance: string, key: string, device: string, basicAuth: boolean, USER: string, PASSW: string };
