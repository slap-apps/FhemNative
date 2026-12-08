<script setup lang="ts">
	import { createExport, exportFileName, type FhemComponentSettings } from '@org/fhem';
	import { renderSVG } from 'uqr';

	// The selected components (old ComponentDetailsComponent and the context menu's export), open while
	// panels.details is set. QR code and file hold the same old export, { type: 'Components', versionCode, data }, so
	// the old app's scanner and file import read them, and so does ImportSheet. Stored components are already
	// compressed (inputs that differ from the defaults), as the old app compressed them before exporting.
	const { panels, rooms } = useEditor();
	const { t } = useI18n();
	// the website has no app version; the old import only checks that there is one
	const version = String(useRuntimeConfig().public.version || '0.0.0');

	const open = computed({ get: () => !!panels.details, set: (value) => { if (!value) panels.details = null; } });
	const components = ref<FhemComponentSettings[]>([]);
	watch(() => panels.details, (value) => {
		if (value) components.value = value.uids.map((uid) => findComponent(rooms.value, uid)?.component).filter((c) => !!c);
	}, { immediate: true });
	const json = computed(() => JSON.stringify(createExport('Components', version, components.value)));
	const qr = computed(() => {
		try {
			return renderSVG(json.value, { ecc: 'L', border: 2 });
		} catch {
			return null; // more than a QR code holds (about 2.9 KB)
		}
	});

	function exportFile() {
		const blob = new Blob([json.value], { type: 'application/json' });
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: exportFileName('Components') });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}
</script>

<template>
	<Sheet v-model:open="open" :title="t('manage.details.title')" :subtitle="t('manage.details.subtitle', components.length)">
		<ul class="overflow-hidden rounded-[22px] bg-accented">
			<li v-for="c in components" :key="c.UID" class="px-4 py-3 not-first:border-t not-first:border-default">
				<b class="block truncate text-[15px] font-medium">{{ c.name }}</b>
				<span class="block truncate font-mono text-xs text-muted">{{ c.UID }}</span>
			</li>
		</ul>
		<div class="flex flex-col items-center gap-3 rounded-[22px] bg-accented p-4 text-center">
			<h3 class="text-[15px] font-medium">{{ t('manage.details.qr') }}</h3>
			<!-- dark on white whatever the theme, so every scanner reads it -->
			<div v-if="qr" role="img" :aria-label="t('manage.details.qr')" class="w-full max-w-64 overflow-hidden rounded-2xl bg-white [&>svg]:h-auto [&>svg]:w-full" v-html="qr"/>
			<p class="text-xs leading-relaxed" :class="qr ? 'text-muted' : 'text-warning'">{{ qr ? t('manage.details.qrHint') : t('manage.details.qrTooLarge') }}</p>
		</div>
		<template #actions>
			<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ t('manage.details.close') }}</UButton>
			<UButton size="lg" icon="i-lucide-download" :disabled="!components.length" @click="exportFile">{{ t('manage.details.export') }}</UButton>
		</template>
	</Sheet>
</template>
