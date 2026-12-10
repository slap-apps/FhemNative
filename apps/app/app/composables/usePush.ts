/**
 * Push notifications on this device (FhemNative Plus): the browser's push subscription, signed with the relay's VAPID
 * key, kept in `push_subscriptions` (RLS: own rows); the relay sends every push of the user's instances to all of them.
 * The service worker (service-worker/sw.ts) opens a push with the instance's key, which this hands to it (pushStore)
 * whenever remote access changes. Needs a service worker (the built app, not `nuxi dev`) and, on iPhones, the app on
 * the home screen.
 */
export const usePush = createSharedComposable(() => {
	const supabase = useSupabase();
	const { user } = useAccount();
	const { remote } = useSettings();
	const { vapidPublicKey } = useRuntimeConfig().public;

	const supported = import.meta.client && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!vapidPublicKey && !!supabase;
	const subscribed = ref(false);
	const permission = ref<NotificationPermission>(supported ? Notification.permission : 'denied');

	const registration = () => (supported ? navigator.serviceWorker.getRegistration() : Promise.resolve(undefined));
	async function refresh() {
		const sub = await (await registration())?.pushManager.getSubscription();
		subscribed.value = !!sub;
	}
	if (supported) refresh();

	// the worker's key follows remote access on this device: set, replaced, or gone (then pushes stop here too)
	watch(remote, async (now, before) => {
		if (!supported) return;
		if (before && before.instance !== now?.instance) await dropPushKey(before.instance);
		if (now) await putPushKey(now.instance, now.key);
		else if (subscribed.value) await disable();
	}, { immediate: true, deep: true });

	const toKey = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

	/** asks for permission, subscribes and stores the subscription; null when it worked, else why not */
	async function enable(): Promise<string | null> {
		if (!supported) return 'unsupported';
		if (!user.value) return 'not-signed-in';
		permission.value = await Notification.requestPermission();
		if (permission.value !== 'granted') return 'denied';
		const reg = await registration();
		if (!reg) return 'no-worker';
		let sub: PushSubscription;
		try {
			sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidPublicKey) });
		} catch {
			return 'subscribe-failed';
		}
		const json = sub.toJSON();
		// a subscription has one row: a former one (another account on this browser) goes first
		await supabase!.from('push_subscriptions').delete().eq('endpoint', json.endpoint!);
		const { error } = await supabase!.from('push_subscriptions').insert({ owner: user.value.id, endpoint: json.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth });
		if (error) {
			await sub.unsubscribe();
			return 'network';
		}
		subscribed.value = true;
		return null;
	}

	async function disable() {
		const sub = await (await registration())?.pushManager.getSubscription();
		if (sub) {
			await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
			await sub.unsubscribe();
		}
		subscribed.value = false;
	}

	return { supported, subscribed, permission, enable, disable };
});
