<script setup lang="ts">
	// Html (legacy fhem-html): renders the HTML of a reading, or the configured rawHtml. As in the old app it is inserted
	// unsanitised as innerHTML: <script> tags don't run, but inline handlers (onerror=…) and styles do. The HTML comes
	// from the user's own FHEM or room config.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading
		? { device: i.value.device, reading: i.value.reading, need: 'reading' }
		: i.value.rawHtml === '' ? { device: i.value.device, need: 'connection' } : null));
	const html = computed(() => String((i.value.device && i.value.reading ? fhem.value() : i.value.rawHtml) ?? ''));

	const custom = computed(() => i.value.customTextProperties);
	const style = computed(() => custom.value && {
		color: i.value.textColor || undefined,
		fontWeight: i.value.textStyle.includes('thin') ? 200 : i.value.textStyle.includes('bold') ? 600 : 400,
		fontStyle: i.value.textStyle.includes('italic') ? 'italic' : 'normal',
		textAlign: i.value.textAlign,
	});
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<!-- eslint-disable-next-line vue/no-v-html -- FHEM HTML, unsanitised as in the old app -->
	<div v-else-if="html" class="size-full overflow-hidden" :class="!(custom && i.textColor) && 'text-default'" :style="style || undefined" v-html="html"/>
	<div v-else class="flex size-full items-center justify-center rounded-2xl border border-dashed border-accented text-muted">
		<UIcon name="i-lucide-code" class="size-4"/>
	</div>
</template>
