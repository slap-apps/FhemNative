// The signed-in user's subscriptions (Supabase `subscriptions`, written only by the Stripe webhook; RLS: own rows).
// The last answer is kept per user, so the FHEM bundle on a LAN without internet keeps answering from it until the
// period it paid for ends. Refreshed on sign-in, when the app becomes visible again and after a checkout.
export type Subscription = {
	id: string
	plan: string
	status: string
	price_id: string
	interval: 'month' | 'year'
	current_period_end: string
	cancel_at_period_end: boolean
};

// past_due: Stripe still retries the payment, so it counts as a grace period
const counting = ['active', 'trialing', 'past_due'];
export const paymentProblem = (s: Subscription) => ['past_due', 'unpaid', 'incomplete'].includes(s.status);
// shortcut: compared with the clock when the list changes, not on a timer; a session open across the end date keeps it
export const isCurrent = (s: Subscription) =>
	(counting.includes(s.status) || (s.status === 'canceled' && s.cancel_at_period_end)) && Date.parse(s.current_period_end) > Date.now();

export const useSubscriptions = createSharedComposable(() => {
	const supabase = useSupabase();
	const { user } = useAccount();
	const cache = useLocalStorage<Record<string, Subscription[]>>('fhemnative.subscriptions', {}, { writeDefaults: false });
	const list = computed(() => (user.value && cache.value[user.value.id]) || []);

	async function refresh() {
		const id = user.value?.id;
		if (!supabase || !id) return;
		const { data, error } = await supabase.from('subscriptions').select('id, plan, status, price_id, interval, current_period_end, cancel_at_period_end');
		// offline or failed: keep the last answer
		if (!error && user.value?.id === id) cache.value = { ...cache.value, [id]: data as Subscription[] };
	}
	// the webhook writes the row a moment after the payment or the switch: ask every 2 s for up to 20 s, until the list
	// changes (a new subscription, or Supporter becoming Plus)
	async function poll() {
		const before = JSON.stringify(list.value);
		for (let i = 0; i < 10; i++) {
			await refresh();
			if (JSON.stringify(list.value) !== before) return;
			await new Promise((resolve) => setTimeout(resolve, 2000));
		}
	}

	watch(() => user.value?.id, refresh, { immediate: true });
	const visibility = useDocumentVisibility();
	watch(visibility, (v) => v === 'visible' && refresh());
	return { list, refresh, poll };
});

export function useEntitlement(feature: string) {
	const { list } = useSubscriptions();
	return computed(() => list.value.some((s) => isCurrent(s) && entitlements[s.plan]?.includes(feature)));
}
