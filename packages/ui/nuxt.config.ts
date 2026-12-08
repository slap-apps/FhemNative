import { defineNuxtConfig } from 'nuxt/config';

// The FhemNative design system, shared by the app and the website (design/preview.html, assets/css/theme.css).
export default defineNuxtConfig({
	modules: ['@nuxt/ui', '@vueuse/nuxt'],
	// General Sans, as in Smart-Sprinkler: downloaded at build time and served from our own domain
	fonts: {
		families: [{ name: 'General Sans', provider: 'fontshare', weights: [400, 500, 600] }],
	},
	icon: {
		clientBundle: {
			scan: true,
		},
	},
});
