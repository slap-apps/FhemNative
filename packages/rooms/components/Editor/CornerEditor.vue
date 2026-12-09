<script setup lang="ts">
	// The corners of a component (inputs borderRadius, customBorder and the four borderRadius<Corner>): a box at 1:1 px
	// with a knob on each corner. Dragging a knob inwards rounds the corner, outside the box makes it square; the chain
	// in the middle keeps all four the same.
	// Values are px as rooms store them, except the default 5, which is drawn as 26px (corners() in utils/inputs.ts):
	// 26px is stored as 5 again, and 5px itself can't be set (it would read as 26).
	const form = defineModel<Record<string, any>>({ required: true });
	const { t } = useI18n();

	const keys = ['borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomRight', 'borderRadiusBottomLeft'] as const;
	const toPx = (stored: unknown) => (Number(stored) === 5 ? 26 : Math.max(0, Number(stored) || 0));
	const toStored = (px: number) => (px === 26 ? 5 : px === 5 ? 6 : px);

	const linked = computed(() => !form.value.customBorder);
	const radii = computed(() => (linked.value ? keys.map(() => toPx(form.value.borderRadius)) : keys.map((k) => toPx(form.value[k]))));
	function set(corner: number, px: number) {
		if (linked.value) {
			form.value.borderRadius = toStored(px);
			for (const k of keys) form.value[k] = toStored(px);
		} else {
			form.value[keys[corner]!] = toStored(px);
		}
	}
	function toggleLink() {
		if (linked.value) {
			// splitting: the four start where the shared value was
			for (const k of keys) form.value[k] = form.value.borderRadius;
			form.value.customBorder = true;
		} else {
			form.value.borderRadius = form.value[keys[0]];
			form.value.customBorder = false;
		}
	}

	// a fixed box, 1:1: big enough to grab four knobs on a phone; rounder than half its height is a pill anyway
	const box = { width: 240, height: 140 };
	const max = computed(() => box.height / 2);
	const shown = (n: number) => Math.min(radii.value[n]!, max.value);

	// knobs sit on the middle of each corner's arc
	const knob = (n: number) => {
		const inset = shown(n) * (1 - Math.SQRT1_2);
		return { [n === 0 || n === 3 ? 'left' : 'right']: `${inset}px`, [n < 2 ? 'top' : 'bottom']: `${inset}px` };
	};
	const area = useTemplateRef<HTMLElement>('area');
	function drag(n: number, event: PointerEvent) {
		const el = event.currentTarget as HTMLElement;
		el.setPointerCapture(event.pointerId);
		const move = (e: PointerEvent) => {
			const r = area.value!.getBoundingClientRect();
			// how far the pointer is inside the box from this corner, on both axes; outside on either → square
			const inX = n === 0 || n === 3 ? e.clientX - r.left : r.right - e.clientX;
			const inY = n < 2 ? e.clientY - r.top : r.bottom - e.clientY;
			const inside = Math.min(inX, inY);
			const px = inside <= 0 ? 0 : Math.min(max.value, Math.round(inside / (1 - Math.SQRT1_2)));
			set(n, px);
		};
		el.onpointermove = move;
		el.onpointerup = () => (el.onpointermove = null);
	}
	function key(n: number, event: KeyboardEvent) {
		const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
		if (!delta) return;
		event.preventDefault();
		set(n, Math.min(max.value, Math.max(0, radii.value[n]! + delta * (event.shiftKey ? 10 : 1))));
	}
	const names = computed(() => [t('components.form.corner.topLeft'), t('components.form.corner.topRight'), t('components.form.corner.bottomRight'), t('components.form.corner.bottomLeft')]);
</script>

<template>
	<div class="flex flex-col items-center gap-4 py-4">
		<div class="relative grid place-items-center rounded-[22px] bg-accented p-8">
			<div
				ref="area" class="relative bg-elevated ring-2 ring-(--ui-primary)"
				:style="{ ...Object.fromEntries(Object.entries(box).map(([k, v]) => [k, `${v}px`])), borderRadius: [0, 1, 2, 3].map((n) => `${shown(n)}px`).join(' ') }">
				<button
					v-for="n in 4" :key="n" type="button" role="slider" :aria-label="names[n - 1]" :aria-valuenow="radii[n - 1]" aria-valuemin="0" :aria-valuemax="max"
					class="absolute -m-2.5 size-5 cursor-grab touch-none rounded-full border-2 border-(--ui-bg) bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ui-primary)"
					:style="knob(n - 1)" @pointerdown.prevent="drag(n - 1, $event)" @keydown="key(n - 1, $event)"/>
				<UButton
					:icon="linked ? 'i-lucide-link' : 'i-lucide-unlink'" color="neutral" :variant="linked ? 'solid' : 'soft'" class="absolute top-1/2 left-1/2 -translate-1/2"
					:aria-label="t('components.form.corner.link')" :aria-pressed="linked" @click="toggleLink"/>
			</div>
			<span
				v-for="n in 4" :key="`v${n}`" class="absolute text-xs text-muted tabular-nums"
				:class="[n === 1 || n === 4 ? 'left-2.5' : 'right-2.5', n < 3 ? 'top-2' : 'bottom-2']">{{ radii[n - 1] }} px</span>
		</div>
		<p class="px-2 text-center text-xs text-muted">{{ t('components.form.corner.hint') }}</p>
	</div>
</template>
