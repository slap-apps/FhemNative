<script setup lang="ts">
	import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

	// "Verträge hier kündigen" (§ 312k BGB): reachable without signing in, from settings and the account page. Asks what
	// the law lists (kind, reason, who, which contract, when), sends it to the Edge Function `cancel-contract` with the
	// button "Jetzt kündigen", then shows the confirmation with date and time to save; the function mails it too.
	const supabase = useSupabase();
	const { user } = useAccount();
	const { t, locale } = useI18n();

	const email = ref(user.value?.email ?? '');
	const name = ref('');
	const kind = ref<'ordinary' | 'extraordinary'>('ordinary');
	const reason = ref('');
	const end = ref('');
	const busy = ref(false);
	const error = ref('');
	const done = ref<{ receivedAt: string, outcome: 'done' | 'review' | 'none', endsAt: string | null, mailed: boolean } | null>(null);

	async function submit() {
		error.value = '';
		const address = email.value.trim().toLowerCase();
		if (!/^\S+@\S+\.\S+$/.test(address)) return (error.value = 'account.error.email');
		if (kind.value === 'extraordinary' && !reason.value.trim()) return (error.value = 'cancel.error.reason');
		busy.value = true;
		const body = { email: address, name: name.value, kind: kind.value, reason: kind.value === 'extraordinary' ? reason.value : '', end: end.value };
		const { data, error: failed } = await supabase!.functions.invoke('cancel-contract', { body });
		busy.value = false;
		if (data) return (done.value = data);
		const code = failed instanceof FunctionsHttpError ? (await failed.context.json().catch(() => ({}))).error : undefined;
		error.value = code === 'rate-limited' ? 'account.error.rateLimit' : failed instanceof FunctionsFetchError ? 'account.error.network' : 'account.error.failed';
	}

	const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value);
	const summary = computed(() => done.value && [
		`${t('cancel.received')}: ${new Date(done.value.receivedAt).toLocaleString(locale.value)}`,
		`${t('cancel.contract')}: ${t('cancel.contractName')}`,
		`${t('account.email')}: ${email.value.trim().toLowerCase()}`,
		...(name.value ? [`${t('cancel.name')}: ${name.value}`] : []),
		`${t('cancel.kind')}: ${t(`cancel.${kind.value}`)}`,
		...(kind.value === 'extraordinary' ? [`${t('cancel.reason')}: ${reason.value}`] : []),
		`${t('cancel.end')}: ${end.value ? date(end.value) : t('cancel.earliest')}`,
	]);
	const result = computed(() => done.value && (done.value.outcome === 'done' && done.value.endsAt
		? t('cancel.result.done', { date: date(done.value.endsAt) })
		: t(`cancel.result.${done.value.outcome === 'none' ? 'none' : 'review'}`)));

	// the law wants the declaration savable with date and time
	function save() {
		const text = [t('cancel.title'), '', ...summary.value!, '', result.value].join('\n');
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: 'fhemnative-kuendigung.txt' });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}
</script>

<template>
	<main class="pb-16">
		<PageLimiterOverflow>
			<AppHeader :title="t('cancel.title')" back="/settings"/>
			<h1 class="mt-4 px-1 text-[34px] leading-tight font-medium tracking-tight">{{ t('cancel.title') }}</h1>

			<p v-if="!supabase" class="mt-6 rounded-[22px] bg-elevated px-5 py-4 text-sm leading-relaxed text-toned">{{ t('cancel.byMail') }}</p>

			<div v-else-if="done" class="mt-6 flex flex-col gap-3 rounded-[22px] bg-elevated p-5" role="status">
				<b class="text-[15px] font-medium">{{ t('cancel.thanks') }}</b>
				<ul class="text-sm leading-relaxed text-toned">
					<li v-for="line in summary" :key="line">{{ line }}</li>
				</ul>
				<p class="text-sm leading-relaxed">{{ result }}</p>
				<p class="text-sm leading-relaxed text-muted">{{ done.mailed ? t('cancel.mailed') : t('cancel.notMailed') }}</p>
				<UButton size="lg" block color="neutral" variant="soft" icon="i-lucide-download" class="rounded-full" @click="save">{{ t('cancel.save') }}</UButton>
			</div>

			<form v-else class="mt-6 flex flex-col gap-4 rounded-[22px] bg-elevated p-5" @submit.prevent="submit">
				<p class="text-sm leading-relaxed text-toned">{{ t('cancel.lead') }}</p>
				<UFormField :label="t('cancel.contract')"><p class="text-[15px]">{{ t('cancel.contractName') }}</p></UFormField>
				<UFormField :label="t('cancel.kind')">
					<PillToggle v-model="kind" :options="[{ value: 'ordinary', label: t('cancel.ordinary') }, { value: 'extraordinary', label: t('cancel.extraordinary') }]"/>
				</UFormField>
				<UFormField v-if="kind === 'extraordinary'" :label="t('cancel.reason')" required>
					<UTextarea v-model="reason" :rows="3" maxlength="2000" class="w-full"/>
				</UFormField>
				<UFormField :label="t('account.email')" :hint="t('cancel.emailHint')" required>
					<UInput v-model="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" class="w-full"/>
				</UFormField>
				<UFormField :label="t('cancel.name')">
					<UInput v-model="name" autocomplete="name" maxlength="200" class="w-full"/>
				</UFormField>
				<UFormField :label="t('cancel.end')" :hint="t('cancel.endHint')">
					<UInput v-model="end" type="date" class="w-full"/>
				</UFormField>
				<p v-if="error" class="text-sm text-warning" role="alert">{{ t(error) }}</p>
				<UButton type="submit" size="lg" block :loading="busy" class="rounded-full">{{ t('cancel.submit') }}</UButton>
			</form>
		</PageLimiterOverflow>
	</main>
</template>
