<script setup lang="ts">
	// Label (legacy fhem-label): a fixed text, or a reading's value with optional aliases (items → alias) and
	// min/max colouring. Without device and reading it needs nothing from FHEM.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading ? { device: i.value.device, reading: i.value.reading, need: 'reading' } : null));
	const live = computed(() => !!(i.value.device && i.value.reading));
	const list = (value: string) => value.split(' ').join('').split(',');

	const text = computed(() => {
		if (!live.value) return i.value.label;
		const value = fhem.value();
		if (i.value.useAlias) {
			const alias = list(i.value.alias);
			const at = list(i.value.items).findIndex((item) => sameValue(value, item));
			if (at > -1 && alias[at]) return alias[at];
		}
		return value;
	});

	const color = computed(() => {
		const value = Number(fhem.value());
		if (live.value && i.value.useMinMax && !Number.isNaN(value)) {
			if (value < i.value.min) return i.value.minColor || 'var(--ui-info)';
			if (value > i.value.max) return i.value.maxColor || 'var(--ui-error)';
		}
		return i.value.color || 'var(--ui-text-highlighted)';
	});
	const style = computed(() => ({
		color: color.value,
		fontSize: `${i.value.size}px`,
		lineHeight: `${i.value.size}px`,
		fontWeight: i.value.textStyle.includes('thin') ? 200 : i.value.textStyle.includes('bold') ? 600 : 400,
		fontStyle: i.value.textStyle.includes('italic') ? 'italic' : 'normal',
		textAlign: i.value.textAlign,
		transform: `rotate(${i.value.rotation}deg)`,
	}));
	const vertical = computed(() => ({ top: 'items-start', bottom: 'items-end' } as Record<string, string>)[i.value.textAlignVert] ?? 'items-center');
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else-if="text === undefined || text === null || text === ''" class="flex size-full items-center justify-center rounded-2xl border border-dashed border-accented text-muted">
		<UIcon name="i-lucide-type" class="size-4"/>
	</div>
	<div v-else class="flex size-full overflow-hidden" :class="vertical">
		<p class="w-full transition-colors" :style="style">{{ text }}{{ i.labelExtension }}</p>
	</div>
</template>
