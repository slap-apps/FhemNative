import { defineNuxtConfig } from 'nuxt/config';

// The FhemNative design system, shared by the app and the website (MIGRATION.md, "New design").
export default defineNuxtConfig({
	modules: ['@nuxt/ui', '@vueuse/nuxt'],
	icon: {
		clientBundle: {
			scan: true,
		},
	},
});
