<script lang="ts">
	import type { Ref } from 'vue';

	// Shared with Thermostat (a .ts file here would be registered as a component). Dragging starts on the handle only,
	// which alone has touch-action none, so a touch elsewhere still scrolls the page; a tap changes nothing. The
	// pointer's place sets the value while moving; `change` is the moment to send: on release, and with `live` on every
	// `threshold`-th move. Keys go on the slider element: arrows and +/- step, sent when let go.
	export function useDial(model: Ref<number>, o: {
		min: () => number;
		max: () => number;
		step: () => number;
		threshold: () => number;
		live: () => boolean;
		change: () => void;
		/** the pointer's place as a fraction of min…max */
		at: (e: PointerEvent) => number;
		/** on pointer down, e.g. to keep the handle's offset to the pointer */
		grab?: (e: PointerEvent) => void;
	}) {
		const dragging = ref(false);
		const fraction = (v: number) => Math.min(1, Math.max(0, (v - o.min()) / (o.max() - o.min() || 1)));
		function set(part: number) {
			const v = Math.round(Math.min(1, Math.max(0, part)) * (o.max() - o.min()) / o.step()) * o.step() + o.min();
			model.value = parseFloat(v.toFixed(1));
		}

		let moves = 0;
		function end() {
			if (!dragging.value) return;
			dragging.value = false;
			o.change();
		}
		const handle = {
			pointerdown(e: PointerEvent) {
				if (e.button) return;
				(e.currentTarget as Element).setPointerCapture(e.pointerId);
				dragging.value = true;
				moves = 0;
				o.grab?.(e);
			},
			pointermove(e: PointerEvent) {
				if (!dragging.value) return;
				set(o.at(e));
				if (++moves !== o.threshold()) return;
				moves = 0;
				if (o.live()) o.change();
			},
			pointerup: end,
			pointercancel: end,
			// Safari ignores touch-action on SVG shapes: a touch on the handle would scroll the page instead of dragging
			touchstart(e: TouchEvent) {
				e.preventDefault();
			},
		};

		const keys: Record<string, (v: number) => number> = {
			'ArrowUp': (v) => v + o.step(),
			'ArrowRight': (v) => v + o.step(),
			'+': (v) => v + o.step(),
			'ArrowDown': (v) => v - o.step(),
			'ArrowLeft': (v) => v - o.step(),
			'-': (v) => v - o.step(),
			'PageUp': (v) => v + o.step() * 10,
			'PageDown': (v) => v - o.step() * 10,
			'Home': () => o.min(),
			'End': () => o.max(),
		};
		const slider = {
			keydown(e: KeyboardEvent) {
				const next = keys[e.key];
				if (!next) return;
				e.preventDefault();
				set(fraction(next(model.value)));
			},
			// held keys repeat keydown: send once when let go
			keyup(e: KeyboardEvent) {
				if (keys[e.key]) o.change();
			},
		};
		return { dragging, fraction, handle, slider };
	}

	/** The pointer's angle around `el`'s centre on a dial open at the bottom by `gap` degrees, from min (left of the
	 *  opening, clockwise) to max; in the opening the nearer end. */
	export function angleFraction(e: PointerEvent, el: Element, gap: number) {
		const box = el.getBoundingClientRect();
		const deg = Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180 / Math.PI;
		const span = 360 - gap;
		const rel = (deg - 90 - gap / 2 + 720) % 360;
		return rel <= span ? rel / span : rel - span < gap / 2 ? 1 : 0;
	}
</script>

<script setup lang="ts">
	// The Circle Slider's gauge: an arc open at the bottom by `gap` degrees, drawn in a 200×200 box that scales with the
	// component, set by dragging its thumb or with the keys.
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
		thickness?: number;
		thumb?: number;
		thumbBorder?: number;
		/** the arc's colours from low to high; '' is the theme's primary */
		colors?: string[];
	}>(), { gap: 90, threshold: 20, live: false, thickness: 13, thumb: 0, thumbBorder: 0, colors: () => [] });
	const model = defineModel<number>({ required: true });
	const emit = defineEmits<{ change: [] }>();
	const id = useId();

	const TICKS = 36;
	const gap = computed(() => Math.min(359, Math.max(1, props.gap)));
	const start = computed(() => 90 + gap.value / 2);
	const span = computed(() => 360 - gap.value);
	const r = computed(() => 98 - Math.max(props.thickness / 2, props.thumb + props.thumbBorder / 2));
	const at = (deg: number, radius: number) => [100 + radius * Math.cos(deg * Math.PI / 180), 100 + radius * Math.sin(deg * Math.PI / 180)];

	const svg = useTemplateRef<SVGSVGElement>('svg');
	const { dragging, fraction, handle, slider } = useDial(model, {
		min: () => props.min,
		max: () => props.max,
		step: () => props.step,
		threshold: () => props.threshold,
		live: () => props.live,
		change: () => emit('change'),
		at: (e) => angleFraction(e, svg.value!, gap.value),
	});

	const track = computed(() => {
		const [x0, y0] = at(start.value, r.value);
		const [x1, y1] = at(start.value + span.value, r.value);
		return `M${x0} ${y0}A${r.value} ${r.value} 0 ${span.value > 180 ? 1 : 0} 1 ${x1} ${y1}`;
	});
	const f = computed(() => fraction(model.value));
	const ticks = computed(() => Array.from({ length: TICKS + 1 }, (_, n) => {
		const deg = start.value + n * span.value / TICKS;
		const [x1, y1] = at(deg, r.value - props.thickness - 6);
		const [x2, y2] = at(deg, r.value - props.thickness - (n % 6 ? 10 : 14));
		return { x1, y1, x2, y2, on: n <= Math.round(f.value * TICKS) };
	}));
	const gradient = computed(() => props.colors.some(Boolean));
</script>

<template>
	<div class="relative size-full select-none [container-type:size]">
		<svg
			ref="svg" viewBox="0 0 200 200" class="absolute inset-0 size-full rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
			role="slider" tabindex="0" :aria-label="label" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="model" :aria-valuetext="valueText"
			v-on="slider">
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
				class="[filter:var(--fn-glow-soft)]" :class="{ 'transition-[stroke-dasharray] duration-300': !dragging }"
				:style="{ stroke: gradient ? `url(#${id})` : 'var(--ui-primary)', strokeDasharray: `${f * 100} 200` }"/>
			<line
				v-for="(t, n) in ticks" :key="n" :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2" stroke-width="1.5" stroke-linecap="round"
				class="stroke-(--dial-tick,var(--ui-text-dimmed)) transition-opacity duration-300" :opacity="t.on ? 1 : 0.4"/>
			<!-- the handle: only here does a drag start; the clear circle makes a small thumb easy to hit -->
			<g
				class="cursor-grab touch-none active:cursor-grabbing" :class="{ 'transition-transform duration-300': !dragging }"
				:style="{ transform: `rotate(${start + f * span}deg)`, transformOrigin: '100px 100px' }" v-on="handle">
				<circle :cx="100 + r" cy="100" :r="Math.max(thumb + 4, 14)" fill="transparent"/>
				<circle v-if="thumb" :cx="100 + r" cy="100" :r="thumb" :stroke-width="thumbBorder" class="fill-(--dial-thumb,var(--ui-text-highlighted)) stroke-(--ui-bg)"/>
			</g>
		</svg>
		<slot/>
	</div>
</template>
