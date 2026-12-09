<script setup lang="ts">
	import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

	// The account and the Supporter subscription. Signed out: sign-in with an email code. Signed in: the Supporter
	// status, checkout and the Stripe portal (Edge Functions `stripe-checkout`, `stripe-portal`), sign-out.
	const supabase = useSupabase();
	const { user, signOut } = useAccount();
	const { list, refresh, poll } = useSubscriptions();
	const supporter = useEntitlement('supporter');
	const { t, locale } = useI18n();
	const toast = useToast();
	const route = useRoute();
	const router = useRouter();

	// the one to show: the running one, else one whose payment failed
	const current = computed(() => list.value.find(isCurrent) ?? list.value.find(paymentProblem));
	const status = computed(() => {
		const s = current.value;
		if (!s) return t('account.status.none');
		if (paymentProblem(s)) return t('account.status.payment');
		const date = new Date(s.current_period_end).toLocaleDateString(locale.value);
		return s.cancel_at_period_end || s.status === 'canceled' ? t('account.status.ends', { date }) : t('account.status.active', { date });
	});

	// the portal needs a Stripe customer, which exists from the first checkout on (also one that wasn't finished)
	const hasCustomer = ref(false);
	watch(user, async (u) => {
		hasCustomer.value = !!u && !!supabase && !!(await supabase.from('customers').select('user_id').maybeSingle()).data;
	}, { immediate: true });

	const interval = ref<'month' | 'year'>('year');
	const busy = ref<'checkout' | 'portal' | null>(null);
	// back to this page: '/account', or '#/account' in the FHEM bundle's hash routes
	const returnUrl = () => new URL(router.resolve('/account').href, location.href).href;

	async function open(name: 'stripe-checkout' | 'stripe-portal', body: object) {
		busy.value = name === 'stripe-checkout' ? 'checkout' : 'portal';
		const { data, error } = await supabase!.functions.invoke<{ url: string }>(name, { body });
		// stays busy while the browser leaves for Stripe
		if (data?.url) return location.assign(data.url);
		busy.value = null;
		const code = error instanceof FunctionsHttpError ? (await error.context.json().catch(() => ({}))).error : undefined;
		const key = code === 'already-subscribed' ? 'alreadySubscribed' : code === 'no-customer' ? 'noCustomer' : error instanceof FunctionsFetchError ? 'network' : 'failed';
		toast.add({ title: t(`account.error.${key}`), color: 'error' });
		if (code === 'already-subscribed') refresh();
	}
	const checkout = () => open('stripe-checkout', { plan: 'supporter', interval: interval.value, returnUrl: returnUrl() });
	const portal = () => open('stripe-portal', { returnUrl: returnUrl() });

	// back from Stripe: `?checkout=done`, in the route or (hash routes) before the hash
	watch(() => route.query.checkout, (checkout) => {
		const search = new URLSearchParams(location.search);
		if (checkout !== 'done' && search.get('checkout') !== 'done') return;
		toast.add({ title: t('account.thanks'), color: 'success' });
		if (search.has('checkout')) history.replaceState(history.state, '', location.pathname + location.hash);
		router.replace({ query: {} });
		poll();
	}, { immediate: true });
</script>

<template>
	<main class="pb-16">
		<PageLimiterOverflow>
			<AppHeader :title="t('account.title')" back="/settings"/>
			<h1 class="mt-4 px-1 text-[34px] leading-tight font-medium tracking-tight">{{ t('account.title') }}</h1>

			<p v-if="!supabase" class="mt-6 rounded-[22px] bg-elevated px-5 py-4 text-sm leading-relaxed text-toned">{{ t('account.unavailable') }}</p>

			<AccountCodeLogin v-else-if="!user" class="mt-6"/>

			<template v-else>
				<div class="mt-6 overflow-hidden rounded-[22px] bg-elevated">
					<SettingsRow :title="user.email ?? ''" :hint="t('account.signedIn')">
						<span v-if="supporter" class="flex-none rounded-[14px] bg-primary px-3 py-1.5 text-[13.5px] text-(--fn-on-primary)">{{ t('account.supporter') }}</span>
					</SettingsRow>
					<SettingsRow :title="t('account.signOut')" @click="signOut">
						<UIcon name="i-lucide-log-out" class="size-5 flex-none text-muted"/>
					</SettingsRow>
				</div>

				<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('account.supporter') }}</h2>
				<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
					<p class="px-5 py-4 text-sm leading-relaxed text-toned">{{ t('account.why') }}</p>
					<SettingsRow :title="t('account.statusTitle')" :hint="status"/>
					<template v-if="!supporter">
						<SettingsRow :title="t('account.interval')" :hint="t('account.priceHint')">
							<PillToggle v-model="interval" :options="[{ value: 'month', label: t('account.month') }, { value: 'year', label: t('account.year') }]"/>
						</SettingsRow>
						<div class="border-t border-default px-4 py-3">
							<UButton size="lg" block :loading="busy === 'checkout'" :disabled="!!busy" class="rounded-full" @click="checkout">{{ t('account.become') }}</UButton>
						</div>
					</template>
					<SettingsRow v-if="hasCustomer || list.length" :title="t('account.manage')" :hint="t('account.manageHint')" :disabled="!!busy" @click="portal">
						<UIcon :name="busy === 'portal' ? 'i-lucide-loader-circle' : 'i-lucide-external-link'" class="size-5 flex-none text-muted" :class="busy === 'portal' && 'animate-spin'"/>
					</SettingsRow>
				</div>
			</template>

			<NuxtLink v-if="supabase" to="/cancel" class="mt-6 block px-2 text-sm text-muted underline">{{ t('cancel.link') }}</NuxtLink>
		</PageLimiterOverflow>
	</main>
</template>
