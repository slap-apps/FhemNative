<script setup lang="ts">
	import { parseExport, type FhemComponentSettings } from '@org/fhem';

	// Components from an export file, a picture of a QR code or the camera, into panels.import.container with new UIDs.
	// Both carry the export format { type: 'Components', data }.
	const { panels, rooms, commit, select } = useEditor();
	const { t } = useI18n();
	const toast = useToast();

	const open = computed({ get: () => !!panels.import, set: (value) => { if (!value) panels.import = null; } });
	const fileInput = useTemplateRef<HTMLInputElement>('file');
	const video = useTemplateRef<HTMLVideoElement>('video');
	const { stream, scan: scanQr, fromImage, stop } = useQrScanner();
	const busy = ref(false);

	function add(text: string) {
		const result = parseExport(text, 'Components');
		if (result === 'wrong-type') return toast.add({ title: t('manage.import.wrongType'), color: 'error' });
		// a QR code or file from anyone: keep only entries shaped like components
		const valid = typeof result === 'string' ? [] : result.data.filter((c): c is FhemComponentSettings =>
			!!c && typeof c === 'object' && typeof c.name === 'string' && !!c.position && typeof c.position === 'object');
		const into = panels.import?.container;
		const list = into ? findContainer(rooms.value, into) : null;
		if (!valid.length || !list || !into) return toast.add({ title: t('manage.import.invalid'), color: 'error' });
		const top = Math.max(0, ...list.map((c) => c.position.zIndex));
		let added: FhemComponentSettings[];
		try {
			added = valid.map((c, n) => {
				const copy = cloneWithNewUIDs({ ...c, inputs: c.inputs ?? {} });
				copy.position.zIndex = top + n + 1;
				return copy;
			});
		} catch {
			return toast.add({ title: t('manage.import.invalid'), color: 'error' }); // pages that aren't lists
		}
		list.push(...added);
		commit();
		added.forEach((c, n) => select(c.UID, into, n > 0));
		toast.add({ title: t('manage.import.done', added.length), color: 'success' });
		open.value = false;
	}

	async function fromFile(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (fileInput.value) fileInput.value.value = '';
		if (!file) return;
		if (!file.type.startsWith('image/')) return add(await file.text());
		busy.value = true;
		try {
			const code = await fromImage(file);
			if (code) add(code);
			else toast.add({ title: t('manage.import.noQr'), color: 'error' });
		} catch {
			toast.add({ title: t('manage.import.noQr'), color: 'error' });
		} finally {
			busy.value = false;
		}
	}

	async function scan() {
		busy.value = true;
		try {
			await scanQr(() => video.value, add);
		} catch {
			toast.add({ title: t('manage.import.noCamera'), color: 'error' });
		} finally {
			busy.value = false;
		}
	}
	watch(open, (value) => value || stop());
</script>

<template>
	<Sheet v-model:open="open" :title="t('manage.import.title')" :subtitle="t('manage.import.subtitle')">
		<div v-if="stream" class="flex flex-col items-center gap-3 rounded-[22px] bg-accented p-4 text-center">
			<video ref="video" muted playsinline class="aspect-square w-full max-w-72 rounded-2xl bg-black object-cover"/>
			<p class="text-xs text-muted">{{ t('manage.import.scanHint') }}</p>
		</div>
		<div v-else class="flex flex-col gap-2 rounded-[22px] bg-accented p-4">
			<UButton color="neutral" variant="soft" size="lg" icon="i-lucide-file-up" block :loading="busy" @click="fileInput?.click()">{{ t('manage.import.file') }}</UButton>
			<p class="px-1 text-xs text-muted">{{ t('manage.import.fileHint') }}</p>
			<UButton color="neutral" variant="soft" size="lg" icon="i-lucide-scan-qr-code" block :loading="busy" @click="scan">{{ t('manage.import.scan') }}</UButton>
		</div>
		<input ref="file" type="file" accept="application/json,.json,image/*" class="hidden" @change="fromFile">
		<template #actions>
			<UButton v-if="stream" color="neutral" variant="soft" size="lg" @click="stop">{{ t('manage.import.stop') }}</UButton>
			<UButton v-else color="neutral" variant="soft" size="lg" @click="open = false">{{ t('manage.import.close') }}</UButton>
		</template>
	</Sheet>
</template>
