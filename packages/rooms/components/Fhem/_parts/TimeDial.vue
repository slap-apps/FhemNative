<script setup lang="ts">
	// The time picker's clock dial (pickerStyle 'dial'), after Android's Material 3 time picker: the time as two large
	// fields, the active one tinted; below, the dial with the hand gliding to the picked value. The hour first, on a
	// 12-hour face with an inner ring for 13–23 and 00 when the day has more than 12 hours; letting go switches to the
	// minutes, whose numbers fade in. A minute between the labels shows as a dot in the knob. Dragging or tapping picks;
	// the fields switch between hour and minute; arrow keys step, Enter switches.
	const props = defineProps<{ hours: string[], minutes: string[] }>();
	const hour = defineModel<string>('hour', { required: true });
	const minute = defineModel<string>('minute', { required: true });
	const { t } = useI18n();
	const mode = ref<'hour' | 'minute'>('hour');

	const outer = 92, inner = 60;
	const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
	const at = (r: number, deg: number) => ({ x: 128 + r * Math.cos(rad(deg)), y: 128 + r * Math.sin(rad(deg)) });

	/** every value with its place: hours of a 24-hour day on two rings, everything else on one */
	const marks = computed(() => {
		if (mode.value === 'hour') {
			const two = props.hours.length > 12;
			return props.hours.map((value) => {
				const n = Number(value);
				const ring = two && (n === 0 || n > 12) ? inner : outer;
				return { value, r: ring, deg: two ? (n % 12) * 30 : (n * 360) / props.hours.length, label: true };
			});
		}
		// minutes: every one can be picked, a label on every fifth (of 60)
		const every = Math.max(1, Math.round(props.minutes.length / 12));
		return props.minutes.map((value, n) => ({ value, r: outer, deg: (n * 360) / props.minutes.length, label: n % every === 0 }));
	});
	const current = computed(() => (mode.value === 'hour' ? hour.value : minute.value));
	const hand = computed(() => marks.value.find((m) => m.value === current.value) ?? marks.value[0]!);

	// the hand's angle without jumps at 12 o'clock, so it glides the short way round
	const angle = ref(hand.value.deg);
	watch(() => hand.value.deg, (deg) => {
		let delta = (deg - angle.value) % 360;
		if (delta > 180) delta -= 360;
		if (delta < -180) delta += 360;
		angle.value += delta;
	});

	const face = useTemplateRef('face');
	const dragging = ref(false);
	function pick(event: PointerEvent) {
		const box = face.value!.getBoundingClientRect();
		const x = ((event.clientX - box.left) / box.width) * 256 - 128;
		const y = ((event.clientY - box.top) / box.height) * 256 - 128;
		const deg = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
		const distance = Math.hypot(x, y);
		// the nearest mark by angle, on the ring nearer to the pointer
		const nearest = marks.value
			.map((m) => ({ m, cost: Math.min(Math.abs(m.deg - deg), 360 - Math.abs(m.deg - deg)) + Math.abs(m.r - distance) / 4 }))
			.sort((a, b) => a.cost - b.cost)[0]!.m;
		// a short tick on phones that can vibrate (only after the first tap, as browsers require)
		if (nearest.value !== current.value && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(4);
		if (mode.value === 'hour') hour.value = nearest.value;
		else minute.value = nearest.value;
	}
	// .prevent on pointerdown: a tap doesn't focus the face, so its keyboard ring shows for the keyboard only
	function down(event: PointerEvent) {
		dragging.value = true;
		face.value!.setPointerCapture(event.pointerId);
		pick(event);
	}
	function up() {
		if (dragging.value && mode.value === 'hour') mode.value = 'minute';
		dragging.value = false;
	}
	function step(by: number) {
		const list = mode.value === 'hour' ? props.hours : props.minutes;
		const next = list[(list.indexOf(current.value) + by + list.length) % list.length]!;
		if (mode.value === 'hour') hour.value = next;
		else minute.value = next;
	}
	// the knob's place for the numbers it covers: they show cut out in the knob's text colour (Material's look)
	const knob = useId();
	// the hand glides to a new value, but follows a finger at once; knob, line and the cut-out all use this place
	const shown = ref(angle.value);
	let glide = 0;
	watch(angle, (to) => {
		cancelAnimationFrame(glide);
		if (dragging.value) return void (shown.value = to);
		const from = shown.value, start = performance.now();
		const frame = (now: number) => {
			const k = Math.min(1, (now - start) / 260);
			shown.value = from + (to - from) * (1 - (1 - k) ** 3);
			if (k < 1) glide = requestAnimationFrame(frame);
		};
		glide = requestAnimationFrame(frame);
	});
	const tip = computed(() => at(hand.value.r, shown.value));
	const field = (active: boolean) => (active ? 'bg-primary/20 text-primary' : 'bg-accented text-highlighted');
</script>

<template>
	<div class="flex flex-col items-center gap-6">
		<div class="flex items-center gap-1.5 tabular-nums">
			<button
				type="button" class="h-20 w-24 rounded-xl text-[52px] leading-none transition-colors" :class="field(mode === 'hour')"
				:aria-label="t('fhemUi.hours')" :aria-pressed="mode === 'hour'" @click="mode = 'hour'">{{ hour }}</button>
			<span class="w-6 text-center text-[52px] leading-none text-highlighted" aria-hidden="true">:</span>
			<button
				type="button" class="h-20 w-24 rounded-xl text-[52px] leading-none transition-colors" :class="field(mode === 'minute')"
				:aria-label="t('fhemUi.minutes')" :aria-pressed="mode === 'minute'" @click="mode = 'minute'">{{ minute }}</button>
		</div>
		<svg
			ref="face" viewBox="0 0 256 256" class="w-full max-w-64 cursor-pointer touch-none select-none rounded-full focus-visible:outline-2 focus-visible:outline-primary"
			role="slider" tabindex="0" :aria-label="mode === 'hour' ? t('fhemUi.hours') : t('fhemUi.minutes')" :aria-valuetext="current"
			@pointerdown.prevent="down" @pointermove="dragging && pick($event)" @pointerup="up" @pointercancel="dragging = false"
			@keydown.right.prevent="step(1)" @keydown.up.prevent="step(1)" @keydown.left.prevent="step(-1)" @keydown.down.prevent="step(-1)"
			@keydown.enter.prevent="mode = mode === 'hour' ? 'minute' : 'hour'">
			<circle cx="128" cy="128" r="128" class="fill-(--ui-bg-accented)"/>
			<defs>
				<clipPath :id="knob"><circle :cx="tip.x" :cy="tip.y" r="22"/></clipPath>
			</defs>
			<!-- the hand -->
			<line x1="128" y1="128" :x2="tip.x" :y2="tip.y" class="stroke-(--ui-primary)" stroke-width="2"/>
			<circle :cx="tip.x" :cy="tip.y" r="22" class="fill-(--ui-primary)"/>
			<circle v-if="!hand.label" :cx="tip.x" :cy="tip.y" r="3" class="fill-(--fn-on-primary)"/>
			<circle cx="128" cy="128" r="4" class="fill-(--ui-primary)"/>
			<Transition
				enter-active-class="transition duration-200 ease-out" enter-from-class="opacity-0 scale-90"
				leave-active-class="transition duration-100 ease-in" leave-to-class="opacity-0" mode="out-in">
				<g :key="mode" class="pointer-events-none origin-center tabular-nums [transform-box:view-box]">
					<!-- the numbers, then once more in the knob's text colour, visible only inside the knob -->
					<g v-for="layer in ['face', 'knob']" :key="layer" :clip-path="layer === 'knob' ? `url(#${knob})` : undefined">
						<template v-for="mark in marks" :key="mark.value">
							<text
								v-if="mark.label" :x="at(mark.r, mark.deg).x" :y="at(mark.r, mark.deg).y" text-anchor="middle" dominant-baseline="central"
								:font-size="mark.r === inner ? 13 : 16"
								:class="layer === 'knob' ? 'fill-(--fn-on-primary)' : mark.r === inner ? 'fill-(--ui-text-muted)' : 'fill-(--ui-text-highlighted)'">
								{{ mark.value }}
							</text>
						</template>
					</g>
				</g>
			</Transition>
		</svg>
	</div>
</template>
