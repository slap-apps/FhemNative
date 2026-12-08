<script setup lang="ts">
	// The old Color Picker's wheel: the inner disc picks the hue (full saturation, lightness kept), the outer ring the
	// lightness (top black, right the pure colour, bottom white). Above it, with `favs`, the favourite colours (shared by
	// all pickers, stored like the old app as '#hex' under 'colorFavs'): a tap sends one, the star keeps or drops the current.
	// `change` carries the hex (no '#') to send: on release, and with `live` on every `threshold`-th move.
	const props = defineProps<{ hex: string, threshold: number, live: boolean, favs: boolean, label: string }>();
	const emit = defineEmits<{ change: [hex: string] }>();

	const hsl = ref<number[]>([0, 0, 0]);
	// the ring knob's angle, clockwise from the top; the right half from the value, either half while dragging
	const ring = ref(0);
	const drag = ref<'hue' | 'ring' | null>(null);
	watch(() => props.hex, (hex) => {
		const parsed = hexToHsl(hex);
		if (!parsed || drag.value) return;
		hsl.value = parsed;
		ring.value = (parsed[2]! / 100) * 180;
	}, { immediate: true });
	const hex = computed(() => hslToHex(hsl.value));

	let moves = 0;
	function angle(e: PointerEvent) {
		const box = (e.currentTarget as Element).getBoundingClientRect();
		return (Math.atan2(e.clientX - box.left - box.width / 2, box.top + box.height / 2 - e.clientY) * 180 / Math.PI + 360) % 360;
	}
	function apply(part: 'hue' | 'ring', deg: number) {
		const [h, s, l] = hsl.value as [number, number, number];
		if (part === 'hue') hsl.value = [Math.round(deg), 100, l];
		else {
			ring.value = deg;
			hsl.value = [h, s, Math.round((deg <= 180 ? deg : 360 - deg) / 180 * 100)];
		}
	}
	function down(part: 'hue' | 'ring', e: PointerEvent) {
		if (e.button) return;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		drag.value = part;
		moves = 0;
		apply(part, angle(e));
	}
	function move(part: 'hue' | 'ring', e: PointerEvent) {
		if (drag.value !== part) return;
		apply(part, angle(e));
		if (++moves !== props.threshold) return;
		moves = 0;
		if (props.live) emit('change', hex.value);
	}
	function up() {
		if (!drag.value) return;
		drag.value = null;
		emit('change', hex.value);
	}

	const keys: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
	function keydown(part: 'hue' | 'ring', e: KeyboardEvent) {
		const dir = keys[e.key];
		if (!dir) return;
		e.preventDefault();
		const [h, , l] = hsl.value as [number, number, number];
		if (part === 'hue') apply('hue', (h + dir * 10 + 360) % 360);
		else apply('ring', (Math.min(100, Math.max(0, l + dir * 5)) / 100) * 180);
	}
	function keyup(e: KeyboardEvent) {
		if (keys[e.key]) emit('change', hex.value);
	}

	const favourites = useLocalStorage<string[]>('colorFavs', []);
	const isFav = computed(() => favourites.value.includes(`#${hex.value}`));
	function toggleFav() {
		const color = `#${hex.value}`;
		favourites.value = isFav.value ? favourites.value.filter((c) => c !== color) : [...favourites.value, color];
	}
	function pick(color: string) {
		hsl.value = hexToHsl(color.slice(1)) ?? hsl.value;
		ring.value = (hsl.value[2]! / 100) * 180;
		emit('change', hex.value);
	}
</script>

<script lang="ts">
	// hexToHSL / HSLToRGB of the old utils (legacy/libs/utils/src/lib/colors.ts)
	function hexToHsl(hex: string): number[] | null {
		const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
		if (!m) return null;
		const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x!, 16) / 255) as [number, number, number];
		const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
		let h = 0, s = 0;
		if (d) {
			s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
			h = (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
		}
		return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
	}
	function hslToHex([h, s, l]: number[]): string {
		const a = (s! / 100) * Math.min(l! / 100, 1 - l! / 100);
		const f = (n: number) => {
			const k = (n + h! / 30) % 12;
			return Math.round((l! / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)) * 255);
		};
		return [f(0), f(8), f(4)].map((c) => c.toString(16).padStart(2, '0')).join('');
	}
</script>

<template>
	<div class="flex size-full flex-col gap-2.5 select-none">
		<div v-if="favs" class="flex flex-none items-center gap-2 overflow-x-auto p-1">
			<button
				v-for="color in favourites" :key="color" type="button" :aria-label="color" :title="color"
				class="size-9 flex-none rounded-full" :class="color === `#${hex}` && 'ring-2 ring-(--ui-text) ring-offset-2 ring-offset-(--ui-bg)'"
				:style="{ background: color }" @click="pick(color)"/>
			<UButton
				class="ml-auto flex-none rounded-full" color="neutral" variant="soft" size="lg" :aria-label="$t('fhemUi.favorite')" :aria-pressed="isFav"
				:icon="isFav ? 'i-lucide-star-off' : 'i-lucide-star'" @click="toggleFav"/>
		</div>
		<div class="min-h-0 flex-1 [container-type:size]">
			<div class="relative mx-auto aspect-square w-[min(100cqw,100cqh)]" data-vaul-no-drag>
				<!-- lightness ring: a 5 % band, as the old wheel -->
				<div
					class="absolute inset-0 cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
					role="slider" tabindex="0" :aria-label="`${label} · ${$t('fhemUi.lightness')}`" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="hsl[2]" :aria-valuetext="`#${hex}`"
					@pointerdown="down('ring', $event)" @pointermove="move('ring', $event)" @pointerup="up" @pointercancel="up"
					@keydown="keydown('ring', $event)" @keyup="keyup">
					<span
						class="absolute inset-0 rounded-full"
						:style="{ background: `linear-gradient(#000, hsl(${hsl[0]} ${hsl[1]}% 50%), #f5f3f0)`, mask: 'radial-gradient(closest-side, transparent 89%, #000 90%)' }"/>
				</div>
				<div
					class="pointer-events-none absolute inset-0" :class="{ 'transition-transform duration-200': drag !== 'ring' }"
					:style="{ transform: `rotate(${ring}deg)` }">
					<span class="absolute top-[-1.2%] left-[46.5%] size-[7%] rounded-full border-2 border-(--ui-text-highlighted) bg-white"/>
				</div>
				<!-- hue disc -->
				<div
					class="absolute inset-[9%] cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
					style="background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red)"
					role="slider" tabindex="0" :aria-label="`${label} · ${$t('fhemUi.hue')}`" aria-valuemin="0" aria-valuemax="360" :aria-valuenow="hsl[0]" :aria-valuetext="`#${hex}`"
					@pointerdown="down('hue', $event)" @pointermove="move('hue', $event)" @pointerup="up" @pointercancel="up"
					@keydown="keydown('hue', $event)" @keyup="keyup">
					<span
						class="pointer-events-none absolute top-1/2 left-1/2 size-[15%] max-h-12.5 max-w-12.5 rounded-full border-2 border-(--ui-text-highlighted)"
						:class="{ 'transition-transform duration-200': drag !== 'hue' }"
						:style="{ background: `#${hex}`, transform: `translate(-50%, -50%) rotate(${hsl[0]}deg) translateY(-200%) rotate(${-hsl[0]!}deg)` }"/>
				</div>
			</div>
		</div>
	</div>
</template>
