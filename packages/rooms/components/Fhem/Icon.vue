<script setup lang="ts">
	// Icon (legacy fhem-icon): iconOn/iconOff by a reading (== getOn), coloured by state or by min/max, with an optional
	// indicator showing another reading in a corner. Without device and reading it shows iconOff.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading ? { device: i.value.device, reading: i.value.reading, need: 'reading' } : null));
	const on = computed(() => sameValue(fhem.value(), i.value.getOn));
	const indicator = computed(() => (i.value.showIndicator ? fhem.value(i.value.indicatorReading) : undefined));
	const showIndicator = computed(() => indicator.value !== undefined && indicator.value !== null && indicator.value !== '');

	const color = computed(() => {
		const value = fhem.value();
		const { min, max } = i.value;
		if (value !== undefined && value !== null) {
			const number = Number(value);
			// text readings match min/max exactly, numbers are compared
			const below = Number.isNaN(number) ? min !== '' && value === min : min !== '' && number < parseFloat(min);
			const above = Number.isNaN(number) ? max !== '' && value === max : max !== '' && number > parseFloat(max);
			if (below) return i.value.minColor || 'var(--ui-info)';
			if (above) return i.value.maxColor || 'var(--ui-error)';
		}
		return on.value ? i.value.iconColorOn || 'var(--ui-primary)' : i.value.iconColorOff || 'var(--ui-text-dimmed)';
	});
	// lit icons glow in the theme's accent, as the design's arcs
	const glow = computed(() => on.value && !i.value.iconColorOn);

	const corner = computed(() => ({
		'top-right': ['top-0 right-0', 'bottom-0 left-0'],
		'top-left': ['top-0 left-0', 'bottom-0 right-0'],
		'bottom-right': ['bottom-0 right-0', 'top-0 left-0'],
		'bottom-left': ['bottom-0 left-0', 'top-0 right-0'],
	} as Record<string, [string, string]>)[i.value.indicatorPosition] ?? ['top-0 right-0', 'bottom-0 left-0']);
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else class="relative size-full">
		<UIcon
			:name="iconName(on ? i.iconOn : i.iconOff)"
			class="absolute transition-all duration-300"
			:class="[showIndicator ? `size-[82%] ${corner[1]}` : 'inset-0 size-full', glow && '[filter:var(--fn-glow)]']"
			:style="{ color, transform: `rotate(${i.rotation}deg)` }"/>
		<span
			v-if="showIndicator"
			class="absolute min-w-5 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold"
			:class="[corner[0], !i.indicatorBackgroundColor && 'bg-accented', !i.indicatorColor && 'text-highlighted']"
			:style="{ color: i.indicatorColor || undefined, backgroundColor: i.indicatorBackgroundColor || undefined }">
			{{ indicator }}
		</span>
	</div>
</template>
