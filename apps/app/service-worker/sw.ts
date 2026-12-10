/// <reference lib="webworker" />
// The app's service worker: what the generated one did (precache the build, the app for every navigation, take over
// at once), and push notifications (FhemNative Plus). A push from the relay is {instance, message}: the message is
// sealed end to end by FHEM's relay module (relay-crypto.ts), opened here with the instance's key (pushStore); older
// than 10 minutes or seen before, it is dropped. Without the key it shows a plain notice, as a push must show something.
import { clientsClaim } from '@vite-pwa/workbox-swkit/core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from '@vite-pwa/workbox-swkit/precaching';
import { NavigationRoute, registerRoute } from '@vite-pwa/workbox-swkit/routing';
import { openPush } from '@org/fhem';
import { pushKeyOf, seenPush } from '../app/utils/pushStore';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string, revision: string | null }> };

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/')));

const decode = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const german = () => (self.navigator.language || 'de').startsWith('de');

async function show(data: PushMessageData | null) {
	let title = 'FhemNative';
	let body = german() ? 'Neue Benachrichtigung von FHEM' : 'New notification from FHEM';
	try {
		const { instance, message } = data?.json() as { instance: string, message: string };
		const key = await pushKeyOf(instance);
		const sealed = decode(message);
		const plain = key ? openPush(decode(key), sealed) : null;
		if (plain) {
			const push = JSON.parse(new TextDecoder().decode(plain)) as { title: string, body: string, time: number };
			const nonce = message.slice(0, 22);
			if (Date.now() / 1000 - push.time > 600 || (await seenPush(nonce))) return;
			title = push.title || title;
			body = push.body;
		}
	} catch {
		// not ours or broken: the plain notice
	}
	await self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: '/' } });
}

self.addEventListener('push', (event) => event.waitUntil(show(event.data)));

// a tap: the app, in the window it already has or a new one
self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	event.waitUntil((async () => {
		const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
		if (windows[0]) return windows[0].focus();
		await self.clients.openWindow((event.notification.data as { url?: string } | null)?.url ?? '/');
	})());
});
