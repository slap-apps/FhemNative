<script setup lang="ts">
	import ArcDial from './_parts/ArcDial.vue';

	// Thermostat (legacy fhem-thermostat): the desired value of `reading` on the design's dial, the measured one
	// (`displayReading`) below it and as the lit ticks between both, as the old tick look did. Both old looks (tube and
	// tick ring) are this dial now; their colour inputs still apply. Sends `set <device> [setReading] <value>`.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	// getNumberOrDefault of the old utils
	const number = (v: unknown, fallback: number) => (isNaN(Number(v)) ? fallback : Number(v));
	const value = ref<number>(i.value.min);
	watch(() => fhem.value(), (v) => (value.value = number(v, i.value.min)), { immediate: true });
	// as the old getCurrentValue: the measured reading, else the desired value
	const current = computed(() => number(fhem.value(i.value.displayReading) || value.value, value.value));
	const step = computed(() => (i.value.steps > 0 ? i.value.steps : 0.1));

	function send() {
		if (sameValue(fhem.value(), value.value)) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${value.value}` : value.value);
	}

	const name = computed(() => i.value.alias || i.value.device);
	const tick = computed(() => i.value.sliderType === 'tick');
	// heating below the desired value, cooling above (old: the current label, the tick look's centre)
	const state = computed(() => (current.value < value.value ? i.value.heatingColor : current.value > value.value ? i.value.coolingColor : ''));
	const fill = computed(() => tick.value && (state.value || i.value.backgroundColor));
	const colors = computed(() => ({
		...(i.value.tickColor && { '--dial-tick': i.value.tickColor }),
		...(i.value.labelColor && { '--label': i.value.labelColor }),
		...(state.value && { '--state': state.value }),
		...(fill.value && { '--dial-fill': fill.value }),
	}));
	// the old tube ran from gradientColor4 (bottom) to 1 (top), the tick ring from tickGradientColor1 to 2
	const gradient = computed<string[]>(() => (tick.value
		? [i.value.tickGradientColor1, i.value.tickGradientColor2]
		: [i.value.gradientColor4, i.value.gradientColor3, i.value.gradientColor2, i.value.gradientColor1]));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<ArcDial
		v-else v-model="value" :style="colors" :min="i.min" :max="i.max" :step="step" :from="current" :colors="gradient"
		:threshold="i.threshold" :live="i.updateOnMove" :label="name" :value-text="`${value}${i.labelExtension}`" @change="send">
		<div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
			<b class="text-[length:17cqmin] leading-none font-medium tracking-tight text-(--label,var(--ui-text-highlighted)) tabular-nums">
				{{ value }}<small class="text-[0.45em]">{{ i.labelExtension }}</small>
			</b>
			<span v-if="current !== value" class="mt-[2cqmin] text-[length:7cqmin] text-(--state,var(--ui-text-muted)) tabular-nums">{{ current }}{{ i.labelExtension }}</span>
			<span v-if="tick" class="max-w-[55cqmin] truncate text-[length:6cqmin] text-(--label,var(--ui-text-muted))">{{ name }}</span>
		</div>
	</ArcDial>
</template>
