<script setup lang="ts">
	import { parseExport, type FhemComponentSettings } from '@org/fhem';
	import type { BarcodeDetector } from 'barcode-detector/ponyfill';

	// Components from an export file, a picture of a QR code or the camera (the old context menu's import from file /
	// photo), into panels.import.container with new UIDs. Both carry the old export { type: 'Components', data }.
	const { panels, rooms, commit, select } = useEditor();
	const { t } = useI18n();
	const toast = useToast();

	const open = computed({ get: () => !!panels.import, set: (value) => { if (!value) panels.import = null; } });
	const fileInput = useTemplateRef<HTMLInputElement>('file');
	const video = useTemplateRef<HTMLVideoElement>('video');
	const stream = shallowRef<MediaStream | null>(null);
	const busy = ref(false);

	// the browser's own detector where it reads QR codes, else the ZXing ponyfill (its wasm comes from a CDN)
	let detector: BarcodeDetector | undefined;
	async function getDetector() {
		if (detector) return detector;
		const native = (globalThis as any).BarcodeDetector;
		const Detector: typeof BarcodeDetector = native && (await native.getSupportedFormats()).includes('qr_code')
			? native
			: (await import('barcode-detector/ponyfill')).BarcodeDetector;
		return (detector = new Detector({ formats: ['qr_code'] }));
	}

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
			const [code] = await (await getDetector()).detect(await createImageBitmap(file));
			if (code) add(code.rawValue);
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
			const found = await getDetector();
			stream.value = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
			await nextTick();
			if (!video.value) return stop();
			video.value.srcObject = stream.value;
			await video.value.play();
			while (stream.value) {
				const [code] = await found.detect(video.value).catch(() => []);
				if (code) {
					stop();
					return add(code.rawValue);
				}
				await new Promise((resolve) => setTimeout(resolve, 250));
			}
		} catch {
			stop();
			toast.add({ title: t('manage.import.noCamera'), color: 'error' });
		} finally {
			busy.value = false;
		}
	}
	function stop() {
		stream.value?.getTracks().forEach((track) => track.stop());
		stream.value = null;
	}
	watch(open, (value) => value || stop());
	onBeforeUnmount(stop);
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
