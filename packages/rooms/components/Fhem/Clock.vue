<script setup lang="ts">
	// Clock: the time as digital text, a seven-segment "alarm" display or an analog dial;
	// format HH:mm:ss or HH:mm. Needs nothing from FHEM.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const now = useNow({ interval: 250 });
	const pad = (n: number) => String(n).padStart(2, '0');
	const time = computed(() => ({ HH: pad(now.value.getHours()), mm: pad(now.value.getMinutes()), ss: pad(now.value.getSeconds()) }));
	const seconds = computed(() => i.value.format.includes('ss'));

	const colors = computed(() => ({
		base: i.value.color || 'var(--ui-text-muted)',
		hour: i.value.hourColor || 'var(--ui-text-highlighted)',
		minute: i.value.minuteColor || 'var(--ui-text-highlighted)',
		second: i.value.secondColor || 'var(--ui-primary)',
	}));

	// seven segments of the first digit (top, top-left, top-right, middle, bottom-left, bottom-right, bottom); the
	// others are the same shapes moved right
	const segments = [
		'M4,39l3,3h6l3-3c0,0-1-1-3-1h-6C5,38,4,39,4,39z',
		'M3,40l3,3v8l-3,2c0,0-1-1-1-3v-7C2,41,3,40,3,40z',
		'M17,40l-3,3v8l3,2c0,0,1-1,1-3v-7C18,41,17,40,17,40z',
		'M7,52H13L16,54L13,56H7L4,54Z',
		'M3,55l3,2v8l-3,3c0,0-1-1-1-3v-7C2,56,3,55,3,55z',
		'M17,55l-3,2v8l3,3c0,0,1-1,1-3v-7C18,56,17,55,17,55z',
		'M4,69l3-3h6l3,3c0,0-1,1-3,1h-6C5,70,4,69,4,69z',
	];
	const lit = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
	const digits = computed(() => {
		const all = [
			{ x: 0, d: time.value.HH[0], fill: colors.value.hour }, { x: 18, d: time.value.HH[1], fill: colors.value.hour },
			{ x: 42, d: time.value.mm[0], fill: colors.value.minute }, { x: 60, d: time.value.mm[1], fill: colors.value.minute },
			{ x: 84, d: time.value.ss[0], fill: colors.value.second }, { x: 102, d: time.value.ss[1], fill: colors.value.second },
		];
		return seconds.value ? all : all.slice(0, 4);
	});

	// the digital text as fixed cells: 7.5 per digit, 5 per colon, centred in their cells
	const text = computed(() => {
		const parts: [string, string][] = [[time.value.HH, colors.value.hour], [time.value.mm, colors.value.minute]];
		if (seconds.value) parts.push([time.value.ss, colors.value.second]);
		const chars: { ch: string, x: number, fill: string, colon?: boolean }[] = [];
		let x = 0;
		parts.forEach(([digits, fill], n) => {
			if (n) {
				chars.push({ ch: ':', x: x + 2.5, fill: colors.value.base, colon: true });
				x += 5;
			}
			for (const ch of digits) {
				chars.push({ ch, x: x + 3.75, fill });
				x += 7.5;
			}
		});
		return { chars, width: x };
	});

	const hands = computed(() => {
		const [h, m, s] = [now.value.getHours(), now.value.getMinutes(), now.value.getSeconds()];
		return { h: h * 30 + m * 0.5, m: m * 6 + s * 0.1, s: s * 6 };
	});
</script>

<template>
	<div class="flex size-full select-none">
		<svg v-if="i.style === 'analog'" class="size-full" viewBox="0 0 100 100">
			<circle :stroke="colors.base" fill="none" cx="50" cy="50" r="48" stroke-width="1"/>
			<g v-if="i.showTicks" :fill="colors.base">
				<rect v-for="n in 12" :key="n" height="3" width="1" x="49.5" y="2" :transform="`rotate(${n * 30} 50 50)`"/>
				<!-- the numerals stand upright on the dial, only their place turns -->
				<text
					v-for="n in 12" :key="`n${n}`" :x="50 + 39 * Math.sin((n * Math.PI) / 6)" :y="50 - 39 * Math.cos((n * Math.PI) / 6)"
					text-anchor="middle" dominant-baseline="central" font-size="7">{{ n }}</text>
			</g>
			<rect :fill="colors.hour" height="30" width="1" x="49.5" y="20" :transform="`rotate(${hands.h} 50 50)`"/>
			<rect :fill="colors.minute" height="40" width="1" x="49.5" y="10" :transform="`rotate(${hands.m} 50 50)`"/>
			<rect v-if="seconds" :fill="colors.second" height="45" width="1" x="49.5" y="5" :transform="`rotate(${hands.s} 50 50)`"/>
			<circle :fill="colors.base" cx="50" cy="50" r="3"/>
		</svg>

		<svg v-else-if="i.digitalStyle === 'alarm'" class="size-full" :viewBox="seconds ? '0 36 122 36' : '0 36 80 36'">
			<g v-for="digit in digits" :key="digit.x" :fill="digit.fill" :transform="`translate(${digit.x} 0)`">
				<path v-for="(path, at) in segments" :key="at" :d="path" :opacity="lit[Number(digit.d)]?.[at] === '1' ? 1 : 0.125"/>
			</g>
			<g :fill="colors.base">
				<circle cx="40" cy="50" r="2"/><circle cx="40" cy="58" r="2"/>
				<template v-if="seconds"><circle cx="82" cy="50" r="2"/><circle cx="82" cy="58" r="2"/></template>
			</g>
		</svg>

		<!-- every character in its own fixed cell: the font has no tabular figures, so running digits would shift -->
		<svg v-else class="size-full font-medium" :viewBox="`0 0 ${text.width} 13`">
			<text v-for="(c, n) in text.chars" :key="n" :x="c.x" :y="c.colon ? 10 : 11" text-anchor="middle" font-size="12" :fill="c.fill">{{ c.ch }}</text>
		</svg>
	</div>
</template>
