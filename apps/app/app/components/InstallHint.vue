<script setup lang="ts">
	// How to install the app, shown only while app.fhemnative.de runs in a browser tab (not in the FHEM bundle: plain
	// http, nothing to install). Chrome, Edge and Android offer their own install dialog (plugins/install-offer.client.ts)
	// → a button. Safari never offers it: on iPhone and iPad it's the share button and "Add to Home Screen", on the Mac
	// "File → Add to Dock" → a short instruction. Closed once, it stays closed here. As in Smart-Sprinkler.
	const { t } = useI18n();
	const { fhemBundle } = useRuntimeConfig().public;
	const offer = useState<(Event & { prompt: () => Promise<void> }) | null>('install-offer', () => null);
	const dismissed = useLocalStorage('fhemnative.installHintClosed', false);

	const kind = ref<'button' | 'ios' | 'mac' | null>(null);
	onMounted(() => {
		const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
		if (installed || fhemBundle) return;
		const ua = navigator.userAgent;
		// iPadOS reports itself as a Mac: a Mac with touch is an iPad
		const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
		const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\//.test(ua);
		kind.value = ios ? 'ios' : safari ? 'mac' : 'button';
	});
	const shown = computed(() => (dismissed.value || !kind.value ? null : kind.value === 'button' ? (offer.value ? 'button' : null) : kind.value));

	async function install() {
		await offer.value?.prompt();
		offer.value = null;
	}
</script>

<template>
	<div v-if="shown" class="flex items-center gap-3 rounded-[22px] bg-elevated py-3 pr-2 pl-4 text-[13px] leading-snug">
		<UIcon :name="shown === 'ios' ? 'i-lucide-share' : 'i-lucide-download'" class="size-4.5 flex-none text-primary"/>
		<p class="min-w-0 flex-1 text-toned">
			<b class="block font-medium text-default">{{ t('install.title') }}</b>
			{{ shown === 'button' ? t('install.button') : shown === 'ios' ? t('install.ios') : t('install.mac') }}
		</p>
		<UButton v-if="shown === 'button'" size="sm" class="rounded-full px-4" @click="install">{{ t('install.action') }}</UButton>
		<button type="button" class="flex size-9 flex-none items-center justify-center rounded-full text-muted" :aria-label="t('install.close')" @click="dismissed = true">
			<UIcon name="i-lucide-x" class="size-4"/>
		</button>
	</div>
</template>
