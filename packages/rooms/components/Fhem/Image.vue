<script setup lang="ts">
	// Image (legacy fhem-image): an image from a reading (an URL FHEM provides, e.g. a cover) or from the configured url,
	// reloaded every updateInterval ms when useCache is off; or a stored local image (imageUrl, a CSS url(data:…)).
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading && !i.value.useLocalImage ? { device: i.value.device, reading: i.value.reading, need: 'reading' } : null));
	const source = computed(() => String((i.value.device && i.value.reading ? fhem.value() : i.value.url) ?? ''));

	// cache busting as the old app: the same address with a changing query every interval
	const stamp = ref(0);
	const reload = computed(() => !i.value.useCache && !i.value.useLocalImage && i.value.updateInterval > 0);
	watchEffect((onCleanup) => {
		if (!reload.value) return;
		const timer = setInterval(() => (stamp.value = Date.now()), i.value.updateInterval);
		onCleanup(() => clearInterval(timer));
	});
	const src = computed(() => (reload.value && stamp.value ? `${source.value}${source.value.includes('?') ? '&' : '?'}dummy=${stamp.value}` : source.value));

	// a broken image shows the default until the address changes
	const failed = ref(false);
	watch(source, () => (failed.value = false));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else-if="i.useLocalImage && i.imageUrl" class="size-full bg-contain bg-center bg-no-repeat" :style="{ backgroundImage: i.imageUrl }"/>
	<img v-else-if="!i.useLocalImage && source && !failed" :src="src" alt="" class="size-full object-contain" @error="failed = true">
	<div v-else class="flex size-full items-center justify-center rounded-2xl bg-elevated text-dimmed">
		<UIcon :name="i.defaultImage === 'default-music.png' && !i.useLocalImage ? 'i-lucide-music' : 'i-lucide-image'" class="size-1/3 max-h-10 max-w-10"/>
	</div>
</template>
