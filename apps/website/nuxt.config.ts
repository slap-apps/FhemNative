import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';

// fhemnative.de: landing page, docs (Markdown in content/<locale>/, Nuxt Content) and the component reference,
// prerendered. The demo and the landing page's phone run the app's rooms against a fake FHEM in the browser.
export default defineNuxtConfig({
	// absolute, so it also resolves when Nx loads this config from the workspace root
	extends: [
		fileURLToPath(new URL('../../packages/ui/nuxt.config.ts', import.meta.url)),
		fileURLToPath(new URL('../../packages/rooms/nuxt.config.ts', import.meta.url)),
	],
	workspaceDir: '../../',
	compatibilityDate: '2026-01-01',
	// @nuxt/ui before @nuxt/content, so Content renders Markdown with Nuxt UI's prose components
	modules: ['@nuxtjs/i18n', '@nuxt/ui', '@nuxt/content', '@vueuse/nuxt'],
	content: {
		// Node's own SQLite while building: no native better-sqlite3 to compile
		experimental: { sqliteConnector: 'native' },
		build: { markdown: { toc: { depth: 3 } } },
	},
	css: ['~/assets/css/styles.css'],
	colorMode: {
		preference: 'dark',
		fallback: 'dark',
	},
	app: {
		head: {
			titleTemplate: '%s | FhemNative',
			meta: [{ property: 'og:image', content: 'https://fhemnative.de/og.png' }, { name: 'twitter:card', content: 'summary_large_image' }],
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
		// plain files, also on Cloudflare Pages (whose own preset would leave out the pages' payloads and answer them
		// from a worker that needs a database for the docs), in apps/website/dist like the other apps
		preset: 'static',
		output: { publicDir: fileURLToPath(new URL('./dist', import.meta.url)) },
		prerender: {
			crawlLinks: true,
			// docs/connection.html, not docs/connection/index.html: Cloudflare Pages answers a folder's index with a 308 to
			// the address with a trailing slash
			autoSubfolderIndex: false,
			routes: ['/'],
		},
	},
});
