<script setup lang="ts">
	// One wheel of the time picker (pickerStyle 'wheel'), after the iOS picker, with its own physics instead of the
	// browser's scrolling: the wheel follows a finger or the mouse 1:1; a flick carries on and slows down evenly (iOS'
	// deceleration), then it settles on a value with a short ease. Endless: after the last value comes the first. Only
	// the visible rows are drawn, each on a cylinder seen from the front (closer together and flatter towards the
	// edges); the fade is the mask. Mouse wheel, a tap on a row and the arrow keys turn it too. The host draws the band
	// behind the middle row.
	const props = defineProps<{ values: string[], label: string }>();
	const model = defineModel<string>({ required: true });

	const row = 36;
	const rows = 7;
	const height = row * rows;
	const tilt = (18 * Math.PI) / 180;
	const radius = row / tilt;
	const count = computed(() => props.values.length);
	const valueAt = (index: number) => props.values[((index % count.value) + count.value) % count.value]!;

	/** the wheel's turn in rows: the value at the middle is valueAt(round(pos)); unbounded, the wheel is endless */
	const pos = ref(Math.max(0, props.values.indexOf(model.value)));
	const centre = computed(() => Math.round(pos.value));
	watch(centre, () => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(3));
	// a new time from outside (the sheet opening on the reading) turns the wheel there, unless it is being turned
	watch(model, (value) => {
		if (busy() || valueAt(centre.value) === value) return;
		pos.value = Math.max(0, props.values.indexOf(value));
	});

	/** the rows around the middle, placed on the cylinder */
	const visible = computed(() => {
		const out: { index: number, value: string, style: Record<string, string> }[] = [];
		for (let index = centre.value - 5; index <= centre.value + 5; index++) {
			const angle = (index - pos.value) * tilt;
			if (Math.abs(angle) >= Math.PI / 2) continue;
			const y = height / 2 + radius * Math.sin(angle) - row / 2;
			out.push({ index, value: valueAt(index), style: { transform: `translate3d(0,${y}px,0) scaleY(${Math.cos(angle)})` } });
		}
		return out;
	});

	// ---- motion: one animation at a time, from `pos` to a whole row ----------------------------------------------
	let frame = 0;
	let animating = false;
	function stop() {
		cancelAnimationFrame(frame);
		animating = false;
	}
	/** turns to `target` (a whole row) in `ms`, slowing down towards the end; the model follows once it is there */
	function glide(target: number, ms: number) {
		stop();
		const from = pos.value, start = performance.now();
		if (from === target) return settle();
		animating = true;
		const tick = (now: number) => {
			const k = Math.min(1, (now - start) / ms);
			pos.value = from + (target - from) * (1 - (1 - k) ** 4);
			if (k < 1) frame = requestAnimationFrame(tick);
			else {
				animating = false;
				settle();
			}
		};
		frame = requestAnimationFrame(tick);
	}
	function settle() {
		pos.value = Math.round(pos.value);
		model.value = valueAt(pos.value);
	}
	const snap = (target = Math.round(pos.value)) => glide(target, 180 + Math.min(420, Math.abs(target - pos.value) * 60));

	// ---- dragging (touch and mouse alike) ------------------------------------------------------------------------
	let dragging = false;
	let startY = 0;
	let moved = 0;
	let samples: { t: number, p: number }[] = [];
	const busy = () => dragging || animating;
	function down(event: PointerEvent) {
		if (event.button) return;
		stop();
		dragging = true;
		startY = event.clientY;
		moved = 0;
		samples = [{ t: event.timeStamp, p: pos.value }];
		// a pointer already gone (lifted in the same moment) can't be captured; the drag works without
		try {
			(event.currentTarget as Element).setPointerCapture(event.pointerId);
		} catch {}
	}
	function move(event: PointerEvent) {
		if (!dragging) return;
		const dy = event.clientY - startY;
		startY = event.clientY;
		moved += Math.abs(dy);
		pos.value -= dy / row;
		samples.push({ t: event.timeStamp, p: pos.value });
		while (samples.length > 2 && event.timeStamp - samples[0]!.t > 100) samples.shift();
	}
	function up(event: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		// a tap: turn to the row that was tapped
		if (moved < 4) {
			const box = (event.currentTarget as Element).getBoundingClientRect();
			const offset = Math.max(-0.99, Math.min(0.99, (event.clientY - box.top - height / 2) / radius));
			return snap(Math.round(pos.value + Math.asin(offset) / tilt));
		}
		// a flick: the speed over the last moments, carried on as iOS does (distance = v × 0.998 / (1 − 0.998)), at
		// most two turns of the wheel; a stop before letting go leaves no speed
		const first = samples[0]!, last = samples.at(-1)!;
		const fresh = event.timeStamp - last.t < 60;
		const speed = fresh && last.t > first.t ? (last.p - first.p) / (last.t - first.t) : 0;
		const travel = Math.max(-2 * count.value, Math.min(2 * count.value, speed * 499));
		const target = Math.round(pos.value + travel);
		glide(target, Math.min(1400, 260 + Math.sqrt(Math.abs(target - pos.value)) * 180));
	}

	// ---- mouse wheel and keys -------------------------------------------------------------------------------------
	const rest = useDebounceFn(() => snap(), 90);
	function wheel(event: WheelEvent) {
		stop();
		pos.value += event.deltaY / row / (event.deltaMode === 1 ? 1 / 16 : 1);
		rest();
	}
	function step(by: number) {
		snap(Math.round(pos.value) + by);
	}
	onBeforeUnmount(stop);
</script>

<template>
	<div
		role="spinbutton" tabindex="0" :aria-label="label" :aria-valuetext="valueAt(centre)"
		class="relative w-20 cursor-grab touch-none overflow-hidden select-none [mask-image:linear-gradient(transparent,rgb(0_0_0/.3)_16%,#000_42%,#000_58%,rgb(0_0_0/.3)_84%,transparent)] focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing"
		:style="{ height: `${height}px` }"
		@pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel.prevent="wheel"
		@keydown.up.prevent="step(-1)" @keydown.down.prevent="step(1)">
		<span
			v-for="item in visible" :key="item.index" aria-hidden="true"
			class="absolute inset-x-0 top-0 flex items-center justify-center text-[23px] tabular-nums will-change-transform"
			:class="item.index === centre ? 'text-highlighted' : 'text-dimmed'" :style="{ height: `${row}px`, ...item.style }">
			{{ item.value }}
		</span>
	</div>
</template>
