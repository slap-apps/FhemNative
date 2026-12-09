<script setup lang="ts">
	import { angleFraction, useDial } from './_parts/ArcDial.vue';

	// Thermostat: the desired value of `reading` and the measured one of `displayReading`, as a thermometer tube
	// ('thermostat', dragged by the bubble beside it) or a tick dial ('tick', dragged by the knob on its ring).
	// Sends `set <device> [setReading] <value>` on release, with updateOnMove also while dragging. Only the handle
	// drags; the keys (arrows, +/-) work on the focused dial.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const number = (v: unknown, fallback: number) => (isNaN(Number(v)) ? fallback : Number(v));
	const value = ref<number>(i.value.min);
	watch(() => fhem.value(), (v) => (value.value = number(v, i.value.min)), { immediate: true });
	// the measured reading, else the desired value
	const current = computed(() => number(fhem.value(i.value.displayReading) || value.value, value.value));
	const step = computed(() => (i.value.steps > 0 ? i.value.steps : 0.1));

	function send() {
		if (sameValue(fhem.value(), value.value)) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${value.value}` : value.value);
	}

	const name = computed(() => i.value.alias || i.value.device);
	const tick = computed(() => i.value.sliderType === 'tick');
	const motion = usePreferredReducedMotion();

	// tube: the liquid's top runs from BOTTOM (min) to TOP (max) in the 200×420 drawing
	const TOP = 45;
	const BOTTOM = 375;
	const WAVE = 43;
	const wave = `M${110 - 2 * WAVE} 0${` q${WAVE / 4} -7 ${WAVE / 2} 0 t${WAVE / 2} 0`.repeat(8)} V420 H${110 - 2 * WAVE}Z`;
	const svg = useTemplateRef<SVGSVGElement>('svg');
	const svgY = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.value!.getScreenCTM()!.inverse()).y;
	let offset = 0;

	const { dragging, fraction, handle, slider } = useDial(value, {
		min: () => i.value.min,
		max: () => i.value.max,
		step: () => step.value,
		threshold: () => i.value.threshold,
		live: () => i.value.updateOnMove,
		change: send,
		// the tick dial is open 60° at the bottom; the tube keeps where on the bubble it was grabbed
		at: (e) => (tick.value ? angleFraction(e, svg.value!, 60) : (BOTTOM - svgY(e) + offset) / (BOTTOM - TOP)),
		grab: (e) => (offset = svgY(e) - level.value),
	});
	const level = computed(() => BOTTOM - fraction(value.value) * (BOTTOM - TOP));

	// heating below the desired value, cooling above; theme colours unless the room sets its own
	const state = computed(() => (current.value < value.value ? 'heating' : current.value > value.value ? 'cooling' : ''));
	const stateText = computed(() => (state.value === 'heating' ? i.value.heatingColor || 'var(--fn-primary-text)' : i.value.coolingColor || 'var(--ui-info)'));
	const tube = computed(() => [
		i.value.gradientColor1 || 'var(--ui-primary)',
		i.value.gradientColor2 || 'var(--ui-primary)',
		i.value.gradientColor3 || 'color-mix(in oklch, var(--ui-primary), var(--ui-secondary))',
		i.value.gradientColor4 || 'var(--ui-secondary)',
	]);

	// tick dial (200×200): ticks from 60 to 75 from the centre over 300°, the ends of the lit range longer
	const TICKS = 100;
	const deg = (f: number) => 120 + f * 300;
	const point = (d: number, radius: number) => [100 + radius * Math.cos(d * Math.PI / 180), 100 + radius * Math.sin(d * Math.PI / 180)];
	const ticks = computed(() => {
		const lo = Math.round(fraction(Math.min(current.value, value.value)) * TICKS);
		const hi = Math.round(fraction(Math.max(current.value, value.value)) * TICKS);
		return Array.from({ length: TICKS + 1 }, (_, n) => {
			const end = n === lo || n === hi;
			const [x1, y1] = point(deg(n / TICKS), 75);
			const [x2, y2] = point(deg(n / TICKS), end ? 50 : 60);
			return { x1, y1, x2, y2, end, on: n >= lo && n <= hi };
		});
	});
	// the measured value beside its tick, 15° away from the desired one
	const currentAt = computed(() => point(deg(fraction(current.value)) + (current.value > value.value ? 15 : -15), 67.5));
	const face = computed(() => ({
		'--face': (state.value === 'heating' && (i.value.heatingColor || 'var(--ui-primary)'))
			|| (state.value === 'cooling' && (i.value.coolingColor || 'var(--ui-info)'))
			|| i.value.backgroundColor || 'var(--ui-bg-elevated)',
		'--label': i.value.labelColor || (state.value ? 'var(--fn-on-primary)' : 'var(--ui-text-highlighted)'),
		'--tick': i.value.tickColor || 'var(--label)',
		'--knob': i.value.tickColor || 'var(--ui-text-highlighted)',
		'--bezel-top': i.value.tickGradientColor1 || 'var(--ui-text-dimmed)',
		'--bezel-bottom': i.value.tickGradientColor2 || 'var(--ui-bg-accented)',
	}));
	const id = useId();
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<svg
		v-else ref="svg" :viewBox="tick ? '0 0 200 200' : '0 0 200 420'" class="size-full outline-none select-none focus-visible:ring-2 focus-visible:ring-primary"
		:class="tick ? 'rounded-full' : 'rounded-xl'" :style="tick ? face : undefined"
		role="slider" tabindex="0" :aria-label="name" :aria-valuemin="i.min" :aria-valuemax="i.max" :aria-valuenow="value" :aria-valuetext="`${value}${i.labelExtension}`"
		v-on="slider">
		<template v-if="tick">
			<defs>
				<linearGradient :id="id" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" style="stop-color: var(--bezel-top)"/>
					<stop offset="1" style="stop-color: var(--bezel-bottom)"/>
				</linearGradient>
			</defs>
			<circle cx="100" cy="100" r="100" :fill="`url(#${id})`"/>
			<circle cx="100" cy="100" r="96" class="fill-(--ui-bg)"/>
			<circle cx="100" cy="100" r="80" class="fill-(--face) transition-[fill] duration-300"/>
			<line
				v-for="(t, n) in ticks" :key="n" :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2" :stroke-width="t.end ? 3 : 1.6"
				:class="t.on ? 'stroke-(--tick)' : 'stroke-(--label) opacity-30'"/>
			<g class="pointer-events-none fill-(--label) font-medium tabular-nums" text-anchor="middle" dominant-baseline="central">
				<text :x="currentAt[0]" :y="currentAt[1]" font-size="11" class="transition-opacity duration-500" :opacity="current === value ? 0 : 1">{{ current }}</text>
				<text x="100" y="98" font-size="40">{{ value }}<tspan font-size="18">{{ i.labelExtension }}</tspan></text>
				<text x="100" y="128" font-size="11" class="font-normal">{{ name }}</text>
			</g>
			<!-- the handle: a knob on the ring at the desired value; the clear circle makes it easy to hit -->
			<g
				class="cursor-grab touch-none active:cursor-grabbing" :class="{ 'transition-transform duration-300': !dragging }"
				:style="{ transform: `rotate(${deg(fraction(value))}deg)`, transformOrigin: '100px 100px' }" v-on="handle">
				<circle cx="188" cy="100" r="16" fill="transparent"/>
				<circle cx="188" cy="100" r="6.5" stroke-width="2" class="fill-(--knob) stroke-(--ui-bg)"/>
			</g>
		</template>
		<template v-else>
			<defs>
				<linearGradient :id="`${id}-liquid`" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="415">
					<stop v-for="(c, n) in tube" :key="n" :offset="[0, 0.2, 0.5, 1][n]" :style="{ stopColor: c }"/>
				</linearGradient>
				<mask :id="`${id}-level`">
					<g :class="{ 'transition-transform duration-300': !dragging }" :style="{ transform: `translateY(${level}px)` }">
						<path :d="wave" fill="white">
							<animateTransform
								v-if="i.enableAnimation && motion !== 'reduce'" attributeName="transform" type="translate" :from="`0 0`" :to="`${-WAVE} 0`"
								dur="1s" repeatCount="indefinite"/>
						</path>
					</g>
				</mask>
			</defs>
			<rect x="110" y="5" width="86" height="410" rx="43" class="fill-(--ui-bg-accented)"/>
			<rect x="110" y="5" width="86" height="410" rx="43" :fill="`url(#${id}-liquid)`" :mask="`url(#${id}-level)`"/>
			<line x1="130" y1="55" x2="130" y2="298" stroke="white" stroke-width="8" stroke-linecap="round" opacity="0.21" stroke-dasharray="153 30" stroke-dashoffset="-20"/>
			<g stroke="white" stroke-width="3" stroke-linecap="round" opacity="0.6">
				<line v-for="n in 9" :key="n" x1="112" x2="130" :y1="TOP + (n - 1) * (BOTTOM - TOP) / 8" :y2="TOP + (n - 1) * (BOTTOM - TOP) / 8"/>
			</g>
			<!-- the handle: the bubble pointing at the liquid's top, desired value over the measured one -->
			<g
				class="cursor-grab touch-none active:cursor-grabbing" :class="{ 'transition-transform duration-300': !dragging }"
				:style="{ transform: `translateY(${level}px)` }" v-on="handle">
				<path d="M96 -12 L112 0 L96 12Z" class="fill-(--ui-border-accented)"/>
				<ellipse cx="50" cy="0" rx="49" ry="39" stroke-width="2" class="fill-(--ui-bg-elevated) stroke-(--ui-border-accented)"/>
				<g class="pointer-events-none font-semibold tabular-nums" text-anchor="middle" dominant-baseline="central">
					<text x="50" y="0" font-size="22" class="fill-(--ui-text-highlighted) transition-transform duration-300" :style="{ transform: `translateY(${current === value ? 0 : -11}px)` }">
						{{ value }}{{ i.labelExtension }}
					</text>
					<text x="50" y="15" font-size="17" class="transition-opacity duration-300" :style="{ fill: stateText }" :opacity="current === value ? 0 : 1">
						{{ current }}{{ i.labelExtension }}
					</text>
				</g>
			</g>
		</template>
	</svg>
</template>
