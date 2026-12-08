import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';

// The FhemNative app at app.fhemnative.de (MIGRATION.md). No server rendering: the service worker precaches the whole
// shell, so the installed app opens at once. It talks straight to FHEM from the browser; there is no server of ours.
export default defineNuxtConfig({
	// absolute, so it also resolves when Nx loads this config from the workspace root
	extends: [fileURLToPath(new URL('../../packages/ui/nuxt.config.ts', import.meta.url))],
	workspaceDir: '../../',
	compatibilityDate: '2026-01-01',
	ssr: false,
	modules: ['@nuxtjs/i18n', '@nuxt/ui', '@vueuse/nuxt', '@vite-pwa/nuxt'],
	css: ['~/assets/css/styles.css'],
	// dark is home, as in Smart-Sprinkler; settings switch it per device
	colorMode: {
		preference: 'dark',
		fallback: 'dark',
	},
	app: {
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
				{ rel: 'manifest', href: '/manifest.webmanifest' },
				{ rel: 'icon', type: 'image/png', href: '/favicon.png' },
				{ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
			],
		},
	},
	pwa: {
		registerType: 'autoUpdate',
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
		generateSW: {
			globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
			navigateFallback: '/',
		},
	},
	i18n: {
		strategy: 'no_prefix',
		defaultLocale: 'de',
		detectBrowserLanguage: {
			useCookie: true,
			cookieKey: 'lang',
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
	},
});
