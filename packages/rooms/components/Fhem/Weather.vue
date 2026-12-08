<script setup lang="ts">
	import { proplantaForecast, type WeatherKind, type WeatherSeries } from '../../utils/weather';

	// Weather (legacy fhem-weather): a PROPLANTA device's forecast. 'details' and 'only-…': a 3-hourly chart per day
	// (swipe between days, or pick one in the row below) of temperature, rain or wind; 'cards': one card per day.
	// Drawn as plain SVG at the box's real size; days snap with CSS scroll-snap (the old app used Swiper).
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, need: 'device' }));
	const days = computed(() => (fhem.device.value && i.value.fhemModule === 'Proplanta' ? proplantaForecast(fhem.device.value.readings) : []));

	const kinds: { value: WeatherKind, label: string }[] = [{ value: 'temp', label: '°C' }, { value: 'rain', label: 'l/m²' }, { value: 'wind', label: 'km/h' }];
	const unit: Record<WeatherKind, string> = { temp: '°', rain: 'l/m²', wind: 'km/h' };
	const color: Record<WeatherKind, string> = { temp: 'var(--ui-secondary)', rain: 'var(--ui-primary)', wind: 'var(--ui-text-muted)' };
	const kind = ref<WeatherKind>('temp');
	const shown = computed(() => ({ 'only-rain': 'rain', 'only-wind': 'wind', 'only-temp': 'temp' } as Record<string, WeatherKind>)[i.value.displayType] ?? kind.value);

	const scroller = ref<HTMLElement>();
	const { width, height } = useElementSize(scroller);
	const day = ref(0);
	function onScroll() {
		const el = scroller.value!;
		day.value = Math.round(el.scrollLeft / (el.clientWidth || 1));
	}
	function show(n: number) {
		day.value = n;
		scroller.value?.scrollTo({ left: n * scroller.value.clientWidth, behavior: 'smooth' });
	}

	const id = useId();
	const PAD = { l: 42, r: 8, t: 10, b: 20 };
	function chart(s: WeatherSeries) {
		const W = width.value, H = height.value, base = H - PAD.b;
		const x = (hour: number) => PAD.l + (hour / 21) * (W - PAD.l - PAD.r);
		const y = (v: number) => PAD.t + ((s.max - v) / (s.max - s.min || 1)) * (base - PAD.t);
		const pts = s.points.map((p) => [x(p.hour), y(p.value)] as const);
		// flat tangents at the points: smooth and never beyond the values, like the old d3 curveMonotoneX
		const line = pts.map(([px, py], n) => {
			if (!n) return `M${px} ${py}`;
			const [qx, qy] = pts[n - 1]!;
			return `C${(qx + px) / 2} ${qy} ${(qx + px) / 2} ${py} ${px} ${py}`;
		}).join('');
		return {
			line,
			area: `${line}L${pts.at(-1)![0]} ${base}L${pts[0]![0]} ${base}Z`,
			y: [s.min, (s.min + s.max) / 2, s.max].map((v) => ({ at: y(v), label: `${Math.round(v * 10) / 10}${unit[shown.value]}` })),
			// every other hour on narrow boxes
			x: s.points.filter((_, n) => W >= 320 || n % 2 === 0).map((p) => ({ at: x(p.hour), label: `${String(p.hour).padStart(2, '0')}:00` })),
		};
	}
	const charts = computed(() => (width.value ? days.value.map((d) => (d.hours[shown.value].points.length ? chart(d.hours[shown.value]) : null)) : []));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else-if="i.displayType === 'cards'" class="flex size-full snap-x snap-mandatory gap-2.5 overflow-x-auto select-none [scrollbar-width:none]">
		<div v-for="(d, n) in days" :key="n" class="flex size-full flex-none snap-start flex-col items-center justify-between gap-2 rounded-2xl bg-elevated p-3 text-center">
			<b class="text-sm font-medium text-highlighted">{{ d.date }}</b>
			<img v-if="d.icon" :src="d.icon" alt="" class="min-h-0 w-1/2 max-w-37.5 min-w-12.5 object-contain">
			<p class="text-2xl font-medium text-highlighted tabular-nums">{{ d.tempMax }}°<span class="text-lg text-muted"> / {{ d.tempMin }}°</span></p>
			<p class="flex items-center gap-1 text-sm text-muted"><UIcon name="i-lucide-droplet" class="size-4"/>{{ d.rain }} l/m²</p>
		</div>
	</div>
	<div v-else class="flex size-full flex-col gap-2.5 overflow-hidden select-none">
		<PillToggle v-if="i.displayType === 'details'" v-model="kind" :options="kinds" class="self-start"/>
		<div ref="scroller" class="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]" @scroll.passive="onScroll">
			<div v-for="(d, n) in days" :key="n" class="size-full flex-none snap-start">
				<svg v-if="charts[n]" class="size-full overflow-visible" :viewBox="`0 0 ${width} ${height}`" role="img" :aria-label="d.date">
					<defs>
						<linearGradient :id="`${id}-${n}`" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" :style="{ stopColor: color[shown], stopOpacity: 0.35 }"/>
							<stop offset="1" :style="{ stopColor: color[shown], stopOpacity: 0 }"/>
						</linearGradient>
					</defs>
					<g class="fill-(--ui-text-muted) text-[10px]">
						<template v-for="(t, k) in charts[n]!.y" :key="k">
							<line :x1="PAD.l" :x2="width" :y1="t.at" :y2="t.at" class="stroke-(--ui-border)" stroke-dasharray="3 5"/>
							<text x="0" :y="t.at + 3">{{ t.label }}</text>
						</template>
						<!-- the last hour ends at the right edge: anchored at its end so it isn't cut off -->
						<text
							v-for="(t, k) in charts[n]!.x" :key="t.label" :x="t.at" :y="height - 4"
							:text-anchor="k === charts[n]!.x.length - 1 ? 'end' : 'middle'">{{ t.label }}</text>
					</g>
					<path :d="charts[n]!.area" :fill="`url(#${id}-${n})`"/>
					<path
						:d="charts[n]!.line" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="[filter:var(--fn-glow)]"
						:style="{ stroke: color[shown] }"/>
				</svg>
			</div>
		</div>
		<div class="flex flex-none gap-1 overflow-x-auto [scrollbar-width:none]">
			<button
				v-for="(d, n) in days" :key="n" type="button" class="flex min-w-14 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1.5 py-2 transition-colors"
				:class="n === day ? 'bg-elevated' : 'hover:bg-elevated/60'" :aria-pressed="n === day" @click="show(n)">
				<span class="text-xs text-muted">{{ d.date }}</span>
				<img v-if="d.icon" :src="d.icon" alt="" class="size-8 object-contain">
				<b class="text-sm font-medium text-highlighted tabular-nums">{{ d.tempMax }}°</b>
				<span class="text-xs text-muted tabular-nums">{{ d.tempMin }}°</span>
			</button>
		</div>
	</div>
</template>
