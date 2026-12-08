<script setup lang="ts">
	// The design's gauge (design/preview.html, svg.gauge) as a slider for Thermostat and Circle Slider: an arc open at
	// the bottom by `gap` degrees, drawn in a 200×200 box that scales with the component. Drag anywhere on it (mouse,
	// touch, pen) or use the arrow keys. Values snap as the old components did (toValueNumber, then one decimal).
	// `change` is the moment to send: on release, and with `live` on every `threshold`-th move (the old fhemNativeMover).
	// Colours come from the parent's CSS variables: --ui-primary (arc), --dial-track, --dial-tick, --dial-fill, --dial-thumb.
	const props = withDefaults(defineProps<{
		min: number;
		max: number;
		step: number;
		label: string;
		valueText: string;
		gap?: number;
		threshold?: number;
		live?: boolean;
		/** ticks light up from here to the value (the thermostat's measured temperature); default min */
		from?: number;
		thickness?: number;
		thumb?: number;
		thumbBorder?: number;
		/** the arc's colours from low to high; '' is the theme's primary */
		colors?: string[];
	}>(), { gap: 90, threshold: 20, live: false, from: undefined, thickness: 13, thumb: 0, thumbBorder: 0, colors: () => [] });
	const model = defineModel<number>({ required: true });
	const emit = defineEmits<{ change: [] }>();
	const id = useId();

	const TICKS = 36;
	const gap = computed(() => Math.min(359, Math.max(1, props.gap)));
	const start = computed(() => 90 + gap.value / 2);
	const span = computed(() => 360 - gap.value);
	const r = computed(() => 98 - Math.max(props.thickness / 2, props.thumb + props.thumbBorder / 2));
	const at = (deg: number, radius: number) => [100 + radius * Math.cos(deg * Math.PI / 180), 100 + radius * Math.sin(deg * Math.PI / 180)];
	const fraction = (v: number) => Math.min(1, Math.max(0, (v - props.min) / (props.max - props.min || 1)));

	const track = computed(() => {
		const [x0, y0] = at(start.value, r.value);
		const [x1, y1] = at(start.value + span.value, r.value);
		return `M${x0} ${y0}A${r.value} ${r.value} 0 ${span.value > 180 ? 1 : 0} 1 ${x1} ${y1}`;
	});
	const f = computed(() => fraction(model.value));
	const lit = computed(() => {
		const from = props.from ?? props.min;
		return [Math.round(fraction(Math.min(from, model.value)) * TICKS), Math.round(fraction(Math.max(from, model.value)) * TICKS)];
	});
	const ticks = computed(() => Array.from({ length: TICKS + 1 }, (_, n) => {
		const deg = start.value + n * span.value / TICKS;
		const [x1, y1] = at(deg, r.value - props.thickness - 6);
		const [x2, y2] = at(deg, r.value - props.thickness - (n % 6 ? 10 : 14));
		return { x1, y1, x2, y2, on: n >= lit.value[0]! && n <= lit.value[1]! };
	}));
	const gradient = computed(() => props.colors.some(Boolean));

	// toValueNumber of the old utils, then one decimal as the old components kept it
	function setFraction(part: number) {
		const v = Math.round(Math.min(1, Math.max(0, part)) * (props.max - props.min) / props.step) * props.step + props.min;
		model.value = parseFloat(v.toFixed(1));
	}

	const svg = ref<SVGSVGElement>();
	const dragging = ref(false);
	let moves = 0;
	function fromPointer(e: PointerEvent) {
		const box = svg.value!.getBoundingClientRect();
		const deg = Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180 / Math.PI;
		let rel = (deg - start.value + 720) % 360;
		// in the opening: the nearer end
		if (rel > span.value) rel = rel - span.value < gap.value / 2 ? span.value : 0;
		setFraction(rel / span.value);
	}
	function down(e: PointerEvent) {
		if (e.button) return;
		svg.value!.setPointerCapture(e.pointerId);
		dragging.value = true;
		moves = 0;
		fromPointer(e);
	}
	function move(e: PointerEvent) {
		if (!dragging.value) return;
		fromPointer(e);
		if (++moves !== props.threshold) return;
		moves = 0;
		if (props.live) emit('change');
	}
	function up() {
		if (!dragging.value) return;
		dragging.value = false;
		emit('change');
	}

	const keys: Record<string, (v: number) => number> = {
		ArrowUp: (v) => v + props.step,
		ArrowRight: (v) => v + props.step,
		ArrowDown: (v) => v - props.step,
		ArrowLeft: (v) => v - props.step,
		PageUp: (v) => v + props.step * 10,
		PageDown: (v) => v - props.step * 10,
		Home: () => props.min,
		End: () => props.max,
	};
	function keydown(e: KeyboardEvent) {
		const next = keys[e.key];
		if (!next) return;
		e.preventDefault();
		setFraction(fraction(next(model.value)));
	}
	// held keys repeat keydown: send once when let go
	function keyup(e: KeyboardEvent) {
		if (keys[e.key]) emit('change');
	}
</script>

<template>
	<div class="relative size-full select-none [container-type:size]">
		<svg
			ref="svg" viewBox="0 0 200 200" class="absolute inset-0 size-full cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
			role="slider" tabindex="0" :aria-label="label" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="model" :aria-valuetext="valueText"
			@pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="keydown" @keyup="keyup">
			<defs v-if="gradient">
				<linearGradient :id="id" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="0">
					<stop
						v-for="(c, n) in colors" :key="n" :offset="colors.length > 1 ? n / (colors.length - 1) : 0"
						:style="{ stopColor: c || 'var(--ui-primary)' }"/>
				</linearGradient>
			</defs>
			<circle cx="100" cy="100" :r="r - thickness / 2" class="fill-(--dial-fill,transparent) transition-[fill] duration-300"/>
			<path :d="track" fill="none" :stroke-width="thickness" stroke-linecap="round" class="stroke-(--dial-track,var(--ui-bg-accented))"/>
			<path
				:d="track" fill="none" :stroke-width="thickness" stroke-linecap="round" pathLength="100"
				class="[filter:var(--fn-glow)]" :class="{ 'transition-[stroke-dasharray] duration-300': !dragging }"
				:style="{ stroke: gradient ? `url(#${id})` : 'var(--ui-primary)', strokeDasharray: `${f * 100} 200` }"/>
			<line
				v-for="(t, n) in ticks" :key="n" :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2" stroke-width="1.5" stroke-linecap="round"
				class="stroke-(--dial-tick,var(--ui-text-dimmed)) transition-opacity duration-300" :opacity="t.on ? 1 : 0.4"/>
			<circle
				v-if="thumb" :cx="100 + r" cy="100" :r="thumb" :stroke-width="thumbBorder" class="fill-(--dial-thumb,var(--ui-text-highlighted)) stroke-(--ui-bg)"
				:class="{ 'transition-transform duration-300': !dragging }" :style="{ transform: `rotate(${start + f * span}deg)`, transformOrigin: '100px 100px' }"/>
		</svg>
		<slot/>
	</div>
</template>
