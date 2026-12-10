<script setup lang="ts">
	import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

	// The account and its subscription. Signed out: sign-in with an email code. Signed in: the status, checkout of Plus or
	// Supporter, the switch from Supporter to Plus and the Stripe portal (Edge Functions `stripe-checkout`,
	// `stripe-portal`), sign-out. One subscription per user: Plus includes Supporter.
	const supabase = useSupabase();
	const { user, signOut } = useAccount();
	const { list, refresh, poll } = useSubscriptions();
	const supporter = useEntitlement('supporter');
	const plus = useEntitlement('plus');
	const { t, locale } = useI18n();
	const toast = useToast();
	const route = useRoute();
	const router = useRouter();

	// the one to show: the running one, else one whose payment failed
	const current = computed(() => list.value.find(isCurrent) ?? list.value.find(paymentProblem));
	const status = computed(() => {
		const s = current.value;
		if (!s) return t('account.status.none');
		const plan = s.plan === 'plus' ? t('account.plus') : t('account.supporter');
		if (paymentProblem(s)) return `${plan} · ${t('account.status.payment')}`;
		const date = new Date(s.current_period_end).toLocaleDateString(locale.value);
		return `${plan} · ${s.cancel_at_period_end || s.status === 'canceled' ? t('account.status.ends', { date }) : t('account.status.active', { date })}`;
	});

	// the portal needs a Stripe customer, which exists from the first checkout on (also one that wasn't finished)
	const hasCustomer = ref(false);
	watch(user, async (u) => {
		hasCustomer.value = !!u && !!supabase && !!(await supabase.from('customers').select('user_id').maybeSingle()).data;
	}, { immediate: true });

	const interval = ref<'month' | 'year'>('year');
	const busy = ref<'plus' | 'supporter' | 'upgrade' | 'portal' | null>(null);
	// back to this page: '/account', or '#/account' in the FHEM bundle's hash routes
	const returnUrl = () => new URL(router.resolve('/account').href, location.href).href;

	async function open(name: 'stripe-checkout' | 'stripe-portal', body: object, what: NonNullable<typeof busy.value>) {
		busy.value = what;
		const { data, error } = await supabase!.functions.invoke<{ url: string }>(name, { body });
		// stays busy while the browser leaves for Stripe
		if (data?.url) return location.assign(data.url);
		busy.value = null;
		const code = error instanceof FunctionsHttpError ? (await error.context.json().catch(() => ({}))).error : undefined;
		const key = code === 'already-subscribed' ? 'alreadySubscribed' : code === 'no-customer' ? 'noCustomer' : error instanceof FunctionsFetchError ? 'network' : 'failed';
		toast.add({ title: t(`account.error.${key}`), color: 'error' });
		if (code === 'already-subscribed') refresh();
	}
	const checkout = (plan: 'plus' | 'supporter') => open('stripe-checkout', { plan, interval: interval.value, returnUrl: returnUrl() }, plan);
	// Stripe's portal, straight on confirming the switch (same interval, the rest of the period credited)
	const upgrade = () => open('stripe-portal', { upgrade: 'plus', returnUrl: returnUrl() }, 'upgrade');
	const portal = () => open('stripe-portal', { returnUrl: returnUrl() }, 'portal');

	// remote access: the account's FHEM instances (relay_instances, own rows), so one whose FHEM is gone can be deleted
	// and doesn't use up the limit unseen
	type Instance = { id: string, name: string, created_at: string, last_seen_at: string | null };
	const { remote, deleteInstance } = useRemote();
	const instances = ref<Instance[]>([]);
	const loadInstances = async () => {
		if (!supabase || !user.value) return (instances.value = []);
		const { data } = await supabase.from('relay_instances').select('id, name, created_at, last_seen_at').order('created_at');
		instances.value = (data ?? []) as Instance[];
	};
	watch(user, loadInstances, { immediate: true });
	const deleting = ref<Instance | null>(null);
	const busyDelete = ref(false);
	async function confirmDelete() {
		busyDelete.value = true;
		const ok = await deleteInstance(deleting.value!.id);
		busyDelete.value = false;
		deleting.value = null;
		if (!ok) return toast.add({ title: t('account.error.failed'), color: 'error' });
		await loadInstances();
	}
	const instanceHint = (i: Instance) => [
		i.last_seen_at ? t('remote.lastSeen', { date: new Date(i.last_seen_at).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' }) }) : t('remote.neverSeen'),
		...(remote.value?.instance === i.id ? [t('remote.thisDevice')] : []),
	].join(' · ');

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
						<span v-if="supporter" class="flex-none rounded-[14px] bg-primary px-3 py-1.5 text-[13.5px] text-(--fn-on-primary)">{{ plus ? t('account.plus') : t('account.supporter') }}</span>
					</SettingsRow>
					<SettingsRow :title="t('account.signOut')" @click="signOut">
						<UIcon name="i-lucide-log-out" class="size-5 flex-none text-muted"/>
					</SettingsRow>
				</div>

				<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('account.subscription') }}</h2>
				<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
					<SettingsRow :title="t('account.statusTitle')" :hint="status"/>
					<!-- no subscription: both offers, one interval for both -->
					<template v-if="!current">
						<SettingsRow :title="t('account.interval')" :hint="t('account.priceHint')">
							<PillToggle v-model="interval" :options="[{ value: 'month', label: t('account.month') }, { value: 'year', label: t('account.year') }]"/>
						</SettingsRow>
						<div v-for="offer in (['plus', 'supporter'] as const)" :key="offer" class="border-t border-default px-5 py-4">
							<b class="block text-[15px] font-medium">{{ offer === 'plus' ? t('account.plus') : t('account.supporter') }}</b>
							<p class="mt-1 text-sm leading-relaxed text-toned">{{ offer === 'plus' ? t('account.plusWhy') : t('account.why') }}</p>
							<UButton
								size="lg" block class="mt-3 rounded-full" :color="offer === 'plus' ? 'primary' : 'neutral'" :variant="offer === 'plus' ? 'solid' : 'soft'"
								:loading="busy === offer" :disabled="!!busy" @click="checkout(offer)">
								{{ offer === 'plus' ? t('account.becomePlus') : t('account.become') }}
							</UButton>
						</div>
					</template>
					<SettingsRow v-else-if="supporter && !plus" :title="t('account.upgrade')" :hint="t('account.upgradeHint')" :disabled="!!busy" @click="upgrade">
						<UIcon :name="busy === 'upgrade' ? 'i-lucide-loader-circle' : 'i-lucide-circle-arrow-up'" class="size-5 flex-none text-primary" :class="busy === 'upgrade' && 'animate-spin'"/>
					</SettingsRow>
					<SettingsRow v-if="hasCustomer || list.length" :title="t('account.manage')" :hint="t('account.manageHint')" :disabled="!!busy" @click="portal">
						<UIcon :name="busy === 'portal' ? 'i-lucide-loader-circle' : 'i-lucide-external-link'" class="size-5 flex-none text-muted" :class="busy === 'portal' && 'animate-spin'"/>
					</SettingsRow>
				</div>
			</template>

			<template v-if="user && instances.length">
				<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('remote.title') }}</h2>
				<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
					<SettingsRow v-for="i in instances" :key="i.id" :title="`${i.name} · ${i.id.slice(-6)}`" :hint="instanceHint(i)">
						<UButton color="neutral" variant="ghost" icon="i-lucide-trash-2" :aria-label="t('remote.deleteInstance', { name: i.name })" @click="deleting = i"/>
					</SettingsRow>
				</div>
				<p class="mt-2 px-2 text-xs leading-relaxed text-muted">{{ t('remote.instancesHint') }}</p>
			</template>
			<Sheet :open="!!deleting" :title="t('remote.deleteTitle')" :subtitle="t('remote.deleteText')" @update:open="!$event && (deleting = null)">
				<template #actions>
					<UButton color="neutral" variant="soft" size="lg" :disabled="busyDelete" @click="deleting = null">{{ t('import.cancel') }}</UButton>
					<UButton color="error" size="lg" :loading="busyDelete" @click="confirmDelete">{{ t('remote.deleteConfirm') }}</UButton>
				</template>
			</Sheet>

			<NuxtLink v-if="supabase" to="/cancel" class="mt-6 block px-2 text-sm text-muted underline">{{ t('cancel.link') }}</NuxtLink>
		</PageLimiterOverflow>
	</main>
</template>
