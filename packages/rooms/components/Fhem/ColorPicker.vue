<script setup lang="ts">
	import ColorWheel from './_parts/ColorWheel.vue';

	// Color Picker: a reading's colour on a colour wheel, in the box or, with usePopup, behind
	// a swatch button in a bottom sheet. Reads and sends the colour as `colorInput` / `colorOutput` ('hex' FF8800,
	// '#hex', 'rgb' rgb(255, 136, 0)); sends `set <device> [setReading] <colour>` unless the reading already has it.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	// sheets open in the host's frame, if it has one (useRoomFrame)
	const frame = useRoomFrame();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const open = ref(false);

	const hex = computed(() => {
		const value = String(fhem.value() ?? '');
		if (i.value.colorInput === 'rgb') {
			return (value.match(/\d+/g) ?? []).slice(0, 3).map((c) => Number(c).toString(16).padStart(2, '0')).join('');
		}
		return i.value.colorInput === '#hex' ? value.slice(1) : value;
	});

	function send(color: string) {
		const rgb = [0, 2, 4].map((n) => parseInt(color.slice(n, n + 2), 16)).join(', ');
		const out = i.value.colorOutput === '#hex' ? `#${color}` : i.value.colorOutput === 'rgb' ? `rgb(${rgb})` : color;
		if (sameValue(fhem.value(), out)) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${out}` : out);
	}

	const title = computed(() => i.value.headline || i.value.device);
	const radius = computed(() => (i.value.customBorder
		? `${i.value.borderRadiusTopLeft}px ${i.value.borderRadiusTopRight}px ${i.value.borderRadiusBottomRight}px ${i.value.borderRadiusBottomLeft}px`
		: `${i.value.borderRadius}px`));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<template v-else-if="i.usePopup">
		<button
			type="button" class="size-full ring-1 ring-default transition-transform active:scale-95" :style="{ background: `#${hex}`, borderRadius: radius }"
			:aria-label="title" aria-haspopup="dialog" @click="open = true"/>
		<Sheet v-model:open="open" :portal="frame.portal.value" :title="title">
			<div :style="{ height: `min(${frame.height.value * 0.6}px, 24rem)` }">
				<ColorWheel :hex="hex" :threshold="i.threshold" :live="i.updateOnMove" :favs="i.showFavMenu" :label="title" @change="send"/>
			</div>
		</Sheet>
	</template>
	<ColorWheel v-else :hex="hex" :threshold="i.threshold" :live="i.updateOnMove" :favs="i.showFavMenu" :label="title" @change="send"/>
</template>
