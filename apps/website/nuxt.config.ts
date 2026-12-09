import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';

// fhemnative.de: landing page and docs, prerendered.
export default defineNuxtConfig({
	// absolute, so it also resolves when Nx loads this config from the workspace root
	extends: [
		fileURLToPath(new URL('../../packages/ui/nuxt.config.ts', import.meta.url)),
		fileURLToPath(new URL('../../packages/rooms/nuxt.config.ts', import.meta.url)),
	],
	workspaceDir: '../../',
	compatibilityDate: '2026-01-01',
	modules: ['@nuxtjs/i18n', '@nuxt/ui', '@vueuse/nuxt'],
	css: ['~/assets/css/styles.css'],
	colorMode: {
		preference: 'dark',
		fallback: 'dark',
	},
	app: {
		head: {
			titleTemplate: '%s | FhemNative',
			link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }, { rel: 'icon', type: 'image/png', href: '/favicon.png' }],
		},
	},
	i18n: {
		baseUrl: 'https://fhemnative.de',
		strategy: 'prefix_except_default',
		detectBrowserLanguage: false,
		defaultLocale: 'de',
		locales: [
			{ code: 'de', language: 'de', file: 'de.json', dir: 'ltr' },
			{ code: 'en', language: 'en', file: 'en.json', dir: 'ltr' },
		],
	},
	// the demo talks to a fake FHEM in the browser: nothing to render on the server
	routeRules: {
		'/demo': { ssr: false },
		'/en/demo': { ssr: false },
	},
	nitro: {
		prerender: {
			crawlLinks: true,
			routes: ['/'],
		},
	},
});
