<script setup lang="ts">
	// Slider: a number reading between min and max in steps. Sends on release, and with updateOnMove also on every
	// `threshold`-th move while dragging. Looks: 'slider' (track, thumb, pin while dragging), 'box' (track between −
	// and +), 'ios-slider' (a thick pill with an icon). The track runs from min at its start (left / bottom) to max at its end.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);
	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));

	const min = computed(() => Number(i.value.min));
	const max = computed(() => Number(i.value.max));
	const step = computed(() => (Number(i.value.steps) > 0 ? Number(i.value.steps) : 0.1));
	const vertical = computed(() => i.value.orientation === 'vertical');
	const box = computed(() => i.value.sliderType === 'box');
	const ios = computed(() => i.value.sliderType === 'ios-slider');
	const pin = computed(() => i.value.sliderType === 'slider' && i.value.showPin);
	const clamp = (v: number) => Math.min(Math.max(v, Math.min(min.value, max.value)), Math.max(min.value, max.value));

	const value = ref(min.value);
	const dragging = ref(false);
	// FHEM's value (min when it isn't a number), except while dragging
	watch(() => fhem.value(), (v) => {
		if (!dragging.value) value.value = isNaN(Number(v)) ? min.value : Number(v);
	}, { immediate: true });

	const text = computed(() => `${value.value}${i.value.labelExtension}`);
	const at = computed(() => Math.min(Math.max((value.value - min.value) / (max.value - min.value) || 0, 0), 1) * 100);
	// the fill grows from the lower number: from the start, or from the end when min > max
	const fill = computed(() => {
		const fromStart = min.value <= max.value;
		const size = `${fromStart ? at.value : 100 - at.value}%`;
		return vertical.value
			? { [fromStart ? 'bottom' : 'top']: 0, left: 0, right: 0, height: size, backgroundColor: i.value.fillColor || undefined }
			: { [fromStart ? 'left' : 'right']: 0, top: 0, bottom: 0, width: size, backgroundColor: i.value.fillColor || undefined };
	});
	const trackStyle = computed(() => (ios.value ? { backgroundColor: i.value.backgroundColor || undefined } : {
		[vertical.value ? 'width' : 'height']: `${i.value.sliderHeight}px`,
		backgroundColor: i.value.backgroundColor || undefined,
	}));
	const thumb = computed(() => ({
		[vertical.value ? 'bottom' : 'left']: `${at.value}%`,
		width: `${i.value.thumbWidth}px`,
		height: `${i.value.thumbHeight}px`,
		backgroundColor: i.value.thumbColor || undefined,
		color: i.value.thumbValueColor || undefined,
	}));

	const trackEl = useTemplateRef<HTMLElement>('track');
	let moves = 0;
	function position(e: PointerEvent) {
		const r = trackEl.value!.getBoundingClientRect();
		const share = vertical.value ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width;
		value.value = parseFloat(clamp(Math.round(share * (max.value - min.value) / step.value) * step.value + min.value).toFixed(1));
	}
	function start(e: PointerEvent) {
		trackEl.value!.setPointerCapture(e.pointerId);
		dragging.value = true;
		moves = 0;
		position(e);
	}
	function move(e: PointerEvent) {
		if (!dragging.value) return;
		position(e);
		if (++moves === Number(i.value.threshold)) {
			moves = 0;
			if (i.value.updateOnMove) send();
		}
	}
	function end() {
		if (!dragging.value) return;
		dragging.value = false;
		send();
	}
	function stepBy(direction: 1 | -1) {
		value.value = clamp(value.value + direction * step.value);
		send();
	}
	function send() {
		if (Number(fhem.value()) === value.value) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${value.value}` : value.value);
	}
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div
		v-else class="flex size-full items-center justify-center gap-2" :class="[vertical && 'flex-col-reverse', box && 'rounded-[26px] bg-elevated p-1.5']"
		:style="{ backgroundColor: (box && i.boxBackgroundColor) || undefined }">
		<button
			v-if="box" type="button" :aria-label="$t('fhemUi.decrease')" class="grid aspect-square flex-none place-items-center rounded-full bg-accented text-highlighted"
			:class="vertical ? 'w-full max-w-11' : 'h-full max-h-11'" :style="{ backgroundColor: i.buttonColor || undefined, color: i.iconColor || undefined }"
			@click="stepBy(-1)">
			<UIcon name="i-lucide-minus" class="size-5"/>
		</button>
		<!-- the iOS track clips its fill with clip-path: a rounded overflow:hidden bleeds a line at its edges in Chrome once
			 the slider sits in a scrolling container page -->
		<div
			ref="track" role="slider" tabindex="0" :aria-label="i.device" :aria-orientation="vertical ? 'vertical' : 'horizontal'"
			:aria-valuemin="Math.min(min, max)" :aria-valuemax="Math.max(min, max)" :aria-valuenow="value" :aria-valuetext="text"
			class="relative min-h-0 min-w-0 flex-1 cursor-pointer touch-none rounded-full bg-accented outline-none select-none focus-visible:ring-2 focus-visible:ring-(--ui-primary)"
			:class="ios && 'self-stretch [clip-path:inset(0_round_9999px)]'" :style="trackStyle"
			@pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="end"
			@keydown.right.up.prevent="stepBy(1)" @keydown.left.down.prevent="stepBy(-1)">
			<span class="absolute rounded-full bg-primary" :class="!dragging && 'transition-[width,height] duration-300'" :style="fill"/>
			<UIcon
				v-if="ios" :name="iconName(i.sliderIcon)" class="absolute size-5 text-(--fn-on-primary)"
				:class="vertical ? 'bottom-4 left-1/2 -translate-x-1/2' : 'top-1/2 left-4 -translate-y-1/2'" :style="{ color: i.iconColor || undefined }"/>
			<span
				v-else class="absolute grid -translate-x-1/2 place-items-center rounded-full bg-inverted text-xs font-medium whitespace-nowrap text-inverted shadow"
				:class="[vertical ? 'left-1/2 translate-y-1/2' : 'top-1/2 -translate-y-1/2', !dragging && 'transition-[left,bottom] duration-300']" :style="thumb">
				<template v-if="i.showValueInThumb">{{ text }}</template>
				<span
					v-if="pin && dragging" class="absolute rounded-full bg-primary px-2.5 py-1 text-(--fn-on-primary)"
					:class="vertical ? 'right-full mr-2' : 'bottom-full mb-2'" :style="{ backgroundColor: i.fillColor || undefined }">{{ text }}</span>
			</span>
		</div>
		<button
			v-if="box" type="button" :aria-label="$t('fhemUi.increase')" class="grid aspect-square flex-none place-items-center rounded-full bg-accented text-highlighted"
			:class="vertical ? 'w-full max-w-11' : 'h-full max-h-11'" :style="{ backgroundColor: i.buttonColor || undefined, color: i.iconColor || undefined }"
			@click="stepBy(1)">
			<UIcon name="i-lucide-plus" class="size-5"/>
		</button>
	</div>
</template>
