import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';

// The FhemNative app. No server rendering, and it talks straight to FHEM from the browser: there is no
// server of ours. Two builds of the same code:
// - app.fhemnative.de (`nx build app`): installable PWA, the service worker precaches the whole shell
// - the FHEM bundle (`nx run app:build:fhem`, FHEM_BUNDLE=1): static files for FHEM's www/fhemnative/, opened as
//   http://<fhem>:8083/fhem/fhemnative/index.html. FHEMWEB has no fallback to index.html, so routes live in the hash;
//   no service worker, since plain http on a LAN address can't run one.
const bundle = !!process.env.FHEM_BUNDLE;
const base = bundle ? '/fhem/fhemnative/' : '/';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineNuxtConfig({
	// absolute, so it also resolves when Nx loads this config from the workspace root
	extends: [
		fileURLToPath(new URL('../../packages/ui/nuxt.config.ts', import.meta.url)),
		fileURLToPath(new URL('../../packages/rooms/nuxt.config.ts', import.meta.url)),
	],
	workspaceDir: '../../',
	compatibilityDate: '2026-01-01',
	ssr: false,
	modules: ['@nuxtjs/i18n', '@nuxt/ui', '@vueuse/nuxt', '@vite-pwa/nuxt'],
	css: ['~/assets/css/styles.css'],
	// the bundle builds next to the app, so both can build at once
	...(bundle && { buildDir: '.nuxt-fhem' }),
	runtimeConfig: {
		public: {
			version,
			fhemBundle: bundle,
			// accounts and the Supporter subscription: the dev project's URL and publishable key, both public (RLS and the
			// Edge Functions guard the data); NUXT_PUBLIC_SUPABASE_URL / _KEY override them. Empty: every account feature
			// hides itself
			supabase: { url: 'https://ihysbgievdbggkxhelpe.supabase.co', key: 'sb_publishable_J-SyoCxG9veySALvVhyYMw_DO2UTn44' }, // gitleaks:allow (publishable key, public by design)
			// remote access (FhemNative Plus): the dev relay; NUXT_PUBLIC_RELAY_URL=wss://relay.fhemnative.de for prod. And where
			// FHEM's update gets the relay module from (the website publishes it with the FHEM bundle)
			relayUrl: 'wss://relay-dev.fhemnative.de',
			fhemUpdateUrl: 'https://fhemnative.de/fhem/controls_fhemnative.txt',
			// push (FhemNative Plus): the dev relay's VAPID public key (apps/relay/wrangler.jsonc); NUXT_PUBLIC_VAPID_PUBLIC_KEY
			// for prod
			vapidPublicKey: 'BG5lKTHFijv9FfH697cJ1aWLECI7X3sMGcSdCPdNMsnv1C4_Bfju2evH_-Xx1xgvGM_hF_Ly7k6DwB_OO6Uf2gM',
		},
	},
	// dark by default; settings switch it per device
	colorMode: {
		preference: 'dark',
		fallback: 'dark',
		storageKey: 'fhemnative.mode',
	},
	router: {
		options: {
			hashMode: bundle,
		},
	},
	app: {
		baseURL: base,
		head: {
			title: 'FhemNative',
			meta: [
				// an app, not a page: no zooming
				{ name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' },
				{ name: 'mobile-web-app-capable', content: 'yes' },
				{ name: 'apple-mobile-web-app-capable', content: 'yes' },
				{ name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
				{ name: 'apple-mobile-web-app-title', content: 'FhemNative' },
			],
			link: [
				// in the HTML itself, so browsers see it before the app starts and offer to install it
				...(bundle ? [] : [{ rel: 'manifest' as const, href: '/manifest.webmanifest' }]),
				{ rel: 'icon' as const, type: 'image/svg+xml', href: `${base}favicon.svg` },
				{ rel: 'icon' as const, type: 'image/png', href: `${base}favicon.png` },
				{ rel: 'apple-touch-icon' as const, href: `${base}apple-touch-icon.png` },
			],
		},
	},
	pwa: {
		disable: bundle,
		registerType: 'autoUpdate',
		// our own worker (service-worker/sw.ts, built by the plugin): precaching as before, and push
		strategies: 'buildSW',
		filename: 'sw.js',
		manifest: {
			name: 'FhemNative',
			short_name: 'FhemNative',
			description: 'Smart Home mit FHEM, ohne Programmierung',
			lang: 'de',
			display: 'standalone',
			start_url: '/',
			// the default theme's background (Glut, dark); icons from design/app-icon.svg: the mark inside the masks' safe
			// zone on that background, so the same files serve as plain and as masked icons
			theme_color: '#120a06',
			background_color: '#120a06',
			icons: [
				{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
				{ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
				{ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
			],
		},
		buildSW: {
			swSrc: 'service-worker/sw.ts',
			globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
			// every file with a revision (the module leaves _nuxt/ without one): then Workbox fetches with cache 'reload', past
			// the browser's cache. Without it a device that once got the app page in place of a script (after 5.0.2) kept it
			// for good, a black screen; the new keys also replace such broken entries once
			dontCacheBustURLsMatching: undefined,
		},
	},
	i18n: {
		strategy: 'no_prefix',
		defaultLocale: 'de',
		detectBrowserLanguage: {
			useCookie: true,
			cookieKey: 'fhemnative.lang',
			fallbackLocale: 'de',
		},
		locales: [
			{ code: 'de', language: 'de', file: 'de.json', dir: 'ltr' },
			{ code: 'en', language: 'en', file: 'en.json', dir: 'ltr' },
		],
	},
	nitro: {
		// the app shell as a file: the service worker opens every page from it (navigateFallback '/')
		prerender: {
			routes: ['/'],
		},
		// the bundle is plain files for FHEMWEB: static everywhere, also where Nitro would pick a host's preset (Cloudflare
		// Pages builds the website, which publishes it); so it always lands in .output-fhem/public
		...(bundle && { preset: 'static', output: { dir: '.output-fhem' } }),
	},
});
