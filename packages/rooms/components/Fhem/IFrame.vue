<script setup lang="ts">
	// IFrame (legacy fhem-iframe): embeds the page a reading names, or the configured url. Like the old app, the
	// address is used as given (no sandbox): it comes from the user's own config or FHEM.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading ? { device: i.value.device, reading: i.value.reading, need: 'reading' } : null));
	const src = computed(() => String((i.value.device && i.value.reading ? fhem.value() : i.value.url) ?? ''));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<iframe v-else-if="src" :src="src" class="size-full rounded-2xl bg-elevated" :class="i.showBorder && 'border border-default'"/>
	<div v-else class="flex size-full items-center justify-center rounded-2xl border border-dashed border-accented text-muted">
		<UIcon name="i-lucide-app-window" class="size-4"/>
	</div>
</template>
