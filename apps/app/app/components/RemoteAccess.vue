<script setup lang="ts">
	import type { SetupStep } from '~/composables/useRemote';

	// The settings' remote access (FhemNative Plus): an offer without Plus; with Plus, set it up at home or add this
	// device to FHEM's existing one; once on, where it goes and removing it from this device, or (at home) for the whole
	// FHEM: the module and the instance go, nothing is left behind. A set-up device shows its access as a code (QR code
	// or text) for another of the user's devices, which reads it by camera, from a picture or pasted, anywhere. Setting up runs in a sheet that shows each step, and
	// offers FHEM's `save` at the end, as removing does.
	const { t, te } = useI18n();
	const plus = useEntitlement('relay');
	const { profile } = useFhem();
	const { remote, atHome, here, setup, join, shareCode, joinByCode, save, forget, removeHere } = useRemote();
	const toast = useToast();

	const steps: SetupStep[] = ['code', 'install', 'pair', 'relay', 'test'];
	const open = ref(false);
	const running = ref<SetupStep | 'join' | null>(null);
	const done = ref<SetupStep[]>([]);
	const error = ref<string | null>(null);
	const finished = ref(false);
	const saved = ref(false);
	const forgetOpen = ref(false);
	const removeOpen = ref(false);
	const removing = ref<'running' | 'done' | 'saved' | null>(null);

	// an error key of ours, or FHEM's / the relay's own text
	const message = (e: string) => {
		const key = `remote.error.${e}`;
		return te(key) ? t(key) : t('remote.error.other', { message: e });
	};

	async function start() {
		done.value = [];
		error.value = null;
		finished.value = saved.value = false;
		open.value = true;
		const result = await setup((step) => {
			if (running.value && running.value !== 'join') done.value.push(running.value);
			running.value = step;
		});
		if (result) error.value = result;
		else {
			done.value.push('test');
			finished.value = true;
		}
		running.value = null;
	}

	async function add() {
		running.value = 'join';
		const result = await join();
		running.value = null;
		toast.add(result ? { title: t('remote.title'), description: message(result), color: 'error' } : { title: t('remote.added'), color: 'success' });
	}

	async function saveConfig() {
		saved.value = (await save()) !== null;
	}

	async function remove() {
		removing.value = 'running';
		const result = await removeHere();
		if (result) {
			removing.value = null;
			removeOpen.value = false;
			return toast.add({ title: t('remote.title'), description: message(result), color: 'error' });
		}
		removing.value = 'done';
	}
	async function saveRemoved() {
		if ((await save()) !== null) removing.value = 'saved';
	}
	function closeRemove() {
		removeOpen.value = false;
		removing.value = null;
	}

	// the code: shown on a set-up device, read on a new one
	const shareOpen = ref(false);
	const copied = ref(false);
	async function copy() {
		await navigator.clipboard.writeText(shareCode.value ?? '');
		copied.value = true;
		setTimeout(() => (copied.value = false), 2000);
	}
	const codeOpen = ref(false);
	const pasted = ref('');
	const reading = ref(false);
	const video = useTemplateRef<HTMLVideoElement>('video');
	const picture = useTemplateRef<HTMLInputElement>('picture');
	const scanner = useQrScanner();
	async function useCode(text: string) {
		reading.value = true;
		const result = await joinByCode(text);
		reading.value = false;
		if (result) return toast.add({ title: t('remote.title'), description: message(result), color: 'error' });
		codeOpen.value = false;
		pasted.value = '';
		toast.add({ title: t('remote.added'), color: 'success' });
	}
	async function scanCode() {
		try {
			await scanner.scan(() => video.value, useCode);
		} catch {
			toast.add({ title: t('remote.title'), description: t('remote.code.noCamera'), color: 'error' });
		}
	}
	async function fromPicture(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (picture.value) picture.value.value = '';
		const text = file ? await scanner.fromImage(file).catch(() => null) : null;
		if (text) return useCode(text);
		toast.add({ title: t('remote.title'), description: t('remote.code.noQr'), color: 'error' });
	}
	watch(codeOpen, (value) => value || scanner.stop());

	const via = computed(() => (profile.value?.relay ? t('remote.now.relay') : t('remote.now.home')));
</script>

<template>
	<div>
		<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('remote.title') }}</h2>
		<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
			<!-- without Plus: what it is and where to get it -->
			<SettingsRow v-if="!plus" :title="t('remote.title')" :hint="t('remote.offer')" @click="navigateTo('/account')">
				<span class="flex-none rounded-[14px] bg-accented px-3 py-1.5 text-[13.5px]">{{ t('account.plus') }}</span>
			</SettingsRow>

			<template v-else-if="remote">
				<SettingsRow :title="t('remote.on')" :hint="via">
					<UIcon name="i-lucide-globe-lock" class="size-5 flex-none text-primary"/>
				</SettingsRow>
				<SettingsRow :title="t('remote.code.share')" :hint="t('remote.code.shareHint')" @click="shareOpen = true">
					<UIcon name="i-lucide-qr-code" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<SettingsRow :title="t('remote.forget')" :hint="t('remote.forgetHint')" @click="forgetOpen = true">
					<UIcon name="i-lucide-unlink" class="size-5 flex-none text-muted"/>
				</SettingsRow>
			</template>

			<template v-else>
				<SettingsRow v-if="here && atHome" :title="t('remote.add')" :hint="t('remote.addHint')" :disabled="!!running" @click="add">
					<UIcon :name="running === 'join' ? 'i-lucide-loader-circle' : 'i-lucide-smartphone'" class="size-5 flex-none text-primary" :class="running === 'join' && 'animate-spin'"/>
				</SettingsRow>
				<SettingsRow
					:title="here ? t('remote.setupAgain') : t('remote.setup')" :hint="atHome ? t('remote.setupHint') : t('remote.setupAway')"
					:class="!atHome && 'opacity-60'" @click="atHome && start()">
					<UIcon name="i-lucide-chevron-right" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<SettingsRow :title="t('remote.code.join')" :hint="t('remote.code.joinHint')" @click="codeOpen = true">
					<UIcon name="i-lucide-scan-qr-code" class="size-5 flex-none text-muted"/>
				</SettingsRow>
			</template>
			<!-- the whole FHEM, at home: module and instance go, for every device -->
			<SettingsRow v-if="plus && atHome && (here || remote)" :title="t('remote.remove')" :hint="t('remote.removeHint')" @click="removeOpen = true">
				<UIcon name="i-lucide-trash-2" class="size-5 flex-none text-error"/>
			</SettingsRow>
		</div>

		<Sheet v-model:open="open" :title="t('remote.setup')" :subtitle="t('remote.setupText')">
			<ul class="space-y-2.5 px-2" aria-live="polite">
				<li v-for="step in steps" :key="step" class="flex items-center gap-3 text-[15px]">
					<UIcon
						:name="done.includes(step) ? 'i-lucide-circle-check' : running === step ? 'i-lucide-loader-circle' : error && !done.includes(step) && steps.indexOf(step) === done.length ? 'i-lucide-circle-x' : 'i-lucide-circle'"
						class="size-5 flex-none" :class="[done.includes(step) ? 'text-primary' : error && steps.indexOf(step) === done.length ? 'text-error' : 'text-dimmed', running === step && 'animate-spin']"/>
					<span :class="!done.includes(step) && running !== step && 'text-muted'">{{ t(`remote.step.${step}`) }}</span>
				</li>
			</ul>
			<p v-if="error" class="mt-4 rounded-2xl bg-error/10 px-4 py-3 text-sm leading-relaxed text-error">{{ message(error) }}</p>
			<p v-if="finished" class="mt-4 px-2 text-sm leading-relaxed text-toned">{{ saved ? t('remote.saved') : t('remote.saveText') }}</p>
			<template #actions>
				<UButton v-if="finished && !saved" color="neutral" variant="soft" size="lg" @click="saveConfig">{{ t('remote.save') }}</UButton>
				<UButton v-if="error" color="neutral" variant="soft" size="lg" @click="start">{{ t('remote.retry') }}</UButton>
				<UButton size="lg" :disabled="!!running" @click="open = false">{{ finished || error ? t('remote.close') : t('remote.running') }}</UButton>
			</template>
		</Sheet>

		<Sheet
			:open="removeOpen" :title="t('remote.remove')"
			:subtitle="removing === 'done' ? t('remote.removedText') : removing === 'saved' ? t('remote.removedSaved') : t('remote.removeText')"
			@update:open="!$event && closeRemove()">
			<template #actions>
				<template v-if="removing === 'done' || removing === 'saved'">
					<UButton v-if="removing === 'done'" color="neutral" variant="soft" size="lg" @click="saveRemoved">{{ t('remote.save') }}</UButton>
					<UButton size="lg" @click="closeRemove">{{ t('remote.close') }}</UButton>
				</template>
				<template v-else>
					<UButton color="neutral" variant="soft" size="lg" :disabled="removing === 'running'" @click="closeRemove">{{ t('import.cancel') }}</UButton>
					<UButton color="error" size="lg" :loading="removing === 'running'" @click="remove">{{ t('remote.removeConfirm') }}</UButton>
				</template>
			</template>
		</Sheet>

		<!-- the code of this device's access: a credential, so it says so -->
		<Sheet v-model:open="shareOpen" :title="t('remote.code.share')" :subtitle="t('remote.code.shareText')">
			<div class="flex flex-col items-center gap-3 rounded-[22px] bg-accented p-4 text-center">
				<QrCode v-if="shareCode" :value="shareCode" :label="t('remote.code.share')"/>
				<p class="text-xs leading-relaxed text-warning">{{ t('remote.code.warning') }}</p>
			</div>
			<template #actions>
				<UButton color="neutral" variant="soft" size="lg" :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="copy">{{ copied ? t('remote.code.copied') : t('remote.code.copy') }}</UButton>
				<UButton size="lg" @click="shareOpen = false">{{ t('remote.close') }}</UButton>
			</template>
		</Sheet>

		<!-- reading a code: camera, picture or pasted -->
		<Sheet v-model:open="codeOpen" :title="t('remote.code.join')" :subtitle="t('remote.code.joinText')">
			<div v-if="scanner.stream.value" class="flex flex-col items-center gap-3 rounded-[22px] bg-accented p-4 text-center">
				<video ref="video" muted playsinline class="aspect-square w-full max-w-72 rounded-2xl bg-black object-cover"/>
			</div>
			<div v-else class="flex flex-col gap-2 rounded-[22px] bg-accented p-4">
				<UButton color="neutral" variant="soft" size="lg" icon="i-lucide-scan-qr-code" block :loading="reading" @click="scanCode">{{ t('remote.code.scan') }}</UButton>
				<UButton color="neutral" variant="soft" size="lg" icon="i-lucide-image" block :disabled="reading" @click="picture?.click()">{{ t('remote.code.picture') }}</UButton>
				<div class="mt-2 flex gap-2">
					<UInput v-model="pasted" :placeholder="t('remote.code.paste')" autocapitalize="off" spellcheck="false" class="min-w-0 flex-1"/>
					<UButton :disabled="!pasted.trim() || reading" :loading="reading" @click="useCode(pasted)">{{ t('remote.code.use') }}</UButton>
				</div>
			</div>
			<input ref="picture" type="file" accept="image/*" class="hidden" @change="fromPicture">
			<template #actions>
				<UButton color="neutral" variant="soft" size="lg" @click="scanner.stream.value ? scanner.stop() : (codeOpen = false)">{{ scanner.stream.value ? t('remote.code.stop') : t('remote.close') }}</UButton>
			</template>
		</Sheet>

		<Sheet v-model:open="forgetOpen" :title="t('remote.forget')" :subtitle="t('remote.forgetText')">
			<template #actions>
				<UButton color="neutral" variant="soft" size="lg" @click="forgetOpen = false">{{ t('import.cancel') }}</UButton>
				<UButton color="error" size="lg" @click="forget(); forgetOpen = false">{{ t('remote.forget') }}</UButton>
			</template>
		</Sheet>
	</div>
</template>
