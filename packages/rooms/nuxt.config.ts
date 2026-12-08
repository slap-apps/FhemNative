import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';
import { iconNames } from './utils/icons';

// Rooms and their FHEM components (MIGRATION.md, phase 4), shared by the app and the website's demo. The host hands
// in the FHEM client with provideConnection(); everything else lives here. Extends nothing itself: hosts list it
// after @org/ui, whose Nuxt UI it uses.
export default defineNuxtConfig({
	icon: {
		customCollections: [{ prefix: 'knx', dir: fileURLToPath(new URL('./assets/icons/knx-uf', import.meta.url)) }],
		// the old app's whole icon list in the bundle: rooms show their icons without the Iconify API, also in the FHEM
		// bundle on a LAN without internet
		clientBundle: {
			icons: Object.values(iconNames),
			// the 161 old icons are ~250 KB uncompressed (the KNX ones are detailed SVGs); well under that gzipped
			sizeLimitKb: 384,
		},
	},
	i18n: {
		locales: [
			// editor texts in their own files: components.* (component catalogue and settings), manage.* (rooms, sharing)
			{ code: 'de', files: ['de.json', 'components.de.json', 'manage.de.json'] },
			{ code: 'en', files: ['en.json', 'components.en.json', 'manage.en.json'] },
		],
	},
});
