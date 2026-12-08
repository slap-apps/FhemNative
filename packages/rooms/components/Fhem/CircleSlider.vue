<script setup lang="ts">
	import ArcDial from './_parts/ArcDial.vue';

	// Circle Slider (legacy fhem-circle-slider): a reading's number on the design's dial with a thumb, open at the bottom
	// by `bottomAngle`. Sends `set <device> [setReading] <value>` on release, with updateOnMove also while dragging.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const value = ref<number>(i.value.min);
	watch(() => fhem.value(), (v) => (value.value = isNaN(Number(v)) ? i.value.min : Number(v)), { immediate: true });

	function send() {
		if (sameValue(fhem.value(), value.value)) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${value.value}` : value.value);
	}

	const label = computed(() => i.value.label || i.value.device);
	// the old sizes were pixels on a dial of about 300 px; the dial draws in 200 units and scales with the box
	const size = (px: number) => (px * 2) / 3;
	const colors = computed(() => ({
		...(i.value.backgroundColor && { '--dial-track': i.value.backgroundColor }),
		...(i.value.circleBackgroundColor && { '--dial-fill': `color-mix(in oklch, ${i.value.circleBackgroundColor} 50%, transparent)` }),
		...(i.value.thumbColor && { '--dial-thumb': i.value.thumbColor, '--sub': i.value.thumbColor }),
		...(i.value.labelColor && { '--label': i.value.labelColor }),
	}));
	const labelPlace = computed(() => (i.value.customLabelPosition
		? { top: `${i.value.labelTopPos}%`, left: `${i.value.labelLeftPos}%` }
		: { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<ArcDial
		v-else v-model="value" :style="colors" :min="i.min" :max="i.max" :step="i.step > 0 ? i.step : 0.1" :gap="i.bottomAngle"
		:thickness="size(i.arcThickness)" :thumb="size(i.thumbRadius)" :thumb-border="size(i.thumbBorder)" :colors="i.fillColors ?? []"
		:threshold="i.threshold" :live="i.updateOnMove" :label="label" :value-text="`${value}${i.labelExtension}`" @change="send">
		<div class="pointer-events-none absolute text-center" :style="labelPlace">
			<p class="leading-tight font-medium text-(--label,var(--ui-text-highlighted)) tabular-nums" :style="{ fontSize: `min(${i.textSize}px, 22cqmin)` }">
				{{ value }}{{ i.labelExtension }}
			</p>
			<p class="max-w-[60cqmin] truncate text-[length:max(0.75rem,6cqmin)] text-(--sub,var(--ui-text-muted))">{{ label }}</p>
		</div>
	</ArcDial>
</template>
