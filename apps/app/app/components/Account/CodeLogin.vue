<script setup lang="ts">
	// Sign-in with a 6-digit code from an email (the pattern of Smart-Sprinkler's Login/Code): the address, then the code
	// in six boxes that take a pasted or autofilled code (autocomplete one-time-code), resend after a minute.
	const { sendCode, verify } = useAccount();
	const { t } = useI18n();

	const email = ref('');
	const code = ref<number[]>([]);
	const step = ref<'email' | 'code'>('email');
	const busy = ref(false);
	const error = ref('');
	const cooldown = ref(0);
	useIntervalFn(() => cooldown.value > 0 && cooldown.value--, 1000);

	async function send() {
		error.value = '';
		const address = email.value.trim().toLowerCase();
		if (!/^\S+@\S+\.\S+$/.test(address)) return (error.value = 'account.error.email');
		busy.value = true;
		error.value = (await sendCode(address)) ?? '';
		busy.value = false;
		if (error.value) return;
		email.value = address;
		code.value = [];
		step.value = 'code';
		cooldown.value = 60;
	}

	async function check() {
		const token = code.value.join('');
		if (token.length !== 6 || busy.value) return;
		error.value = '';
		busy.value = true;
		error.value = (await verify(email.value, token)) ?? '';
		busy.value = false;
		if (error.value) code.value = [];
	}
</script>

<template>
	<form v-if="step === 'email'" class="flex flex-col gap-3 rounded-[22px] bg-elevated p-4" @submit.prevent="send">
		<p class="px-1 text-sm leading-relaxed text-toned">{{ t('account.lead') }}</p>
		<UInput
			v-model="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
			:placeholder="t('account.email')" :aria-label="t('account.email')" class="w-full" autofocus/>
		<p v-if="error" class="px-1 text-sm text-warning" role="alert">{{ t(error) }}</p>
		<UButton type="submit" size="lg" block :loading="busy" class="rounded-full">{{ t('account.send') }}</UButton>
	</form>

	<form v-else class="flex flex-col gap-3 rounded-[22px] bg-elevated p-4" @submit.prevent="check">
		<p class="px-1 text-sm leading-relaxed text-toned">{{ t('account.codeLead', { email }) }}</p>
		<UPinInput
			v-model="code" :length="6" type="number" otp size="xl" autofocus :aria-label="t('account.code')" class="w-full max-w-sm justify-between self-center"
			:ui="{ base: 'size-12 rounded-2xl bg-default ring-0 text-xl focus-visible:ring-2 focus-visible:ring-primary' }" @complete="check"/>
		<p v-if="error" class="px-1 text-sm text-warning" role="alert">{{ t(error) }}</p>
		<UButton type="submit" size="lg" block :loading="busy" :disabled="code.join('').length !== 6" class="rounded-full">{{ t('account.signIn') }}</UButton>
		<div class="flex justify-between px-1 text-sm">
			<button type="button" class="text-muted" @click="step = 'email'; error = ''">{{ t('account.otherEmail') }}</button>
			<button type="button" class="text-toned disabled:text-dimmed" :disabled="cooldown > 0 || busy" @click="send">
				{{ cooldown > 0 ? t('account.resendIn', { s: cooldown }) : t('account.resend') }}
			</button>
		</div>
	</form>
</template>
