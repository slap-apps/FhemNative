<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';

	// A room's or a container's components, placed in percent of this box; past 100% the scrolling parent scrolls.
	// `container` is the room's UID or the container page's containerUID: the editor places components by it.
	// While editing, the grid shows (in a room down to the visible bottom and below the lowest component, so there is
	// room to drag further; frozen while a drag runs), and a tap on empty space makes this the place for new components;
	// in the room it also clears the selection, in a container it goes on to the container component, which selects it.
	const props = defineProps<{ components: FhemComponentSettings[], container: string }>();
	const editor = useEditor();
	// in the settings form's live preview a component is shown as outside editing
	const inPreview = inject(previewKey, false);
	const editing = computed(() => editor.editing.value && !inPreview);
	const nested = inject(nestedKey, false);
	provide(nestedKey, true);

	const box = useTemplateRef<HTMLElement>('box');
	const { height: boxHeight } = useElementSize(box);
	// the room's scrolling area (index.vue / demo.vue): its visible height is where the grid has to reach at least
	const scroller = computed(() => (nested ? null : box.value?.closest<HTMLElement>('.overflow-y-auto') ?? null));
	const { height: viewHeight } = useElementSize(scroller);

	/** where the lowest component ends, in percent of the box's height */
	const lowestNow = computed(() => Math.max(0, ...props.components.map((c) => percent(c.position.top) + percent(c.position.height))));
	/** how far the grid reaches, in percent of the box's height */
	const reachNow = computed(() => {
		if (nested) return 100;
		const visible = boxHeight.value ? ((viewHeight.value - 12) / boxHeight.value) * 100 : 100;
		return Math.max(100, visible, lowestNow.value + 25);
	});
	// held while a press runs in this room, so dragging a component down doesn't grow the scroll area under it
	const held = ref<{ lowest: number, reach: number } | null>(null);
	const lowest = computed(() => held.value?.lowest ?? lowestNow.value);
	const reach = computed(() => held.value?.reach ?? reachNow.value);
	function hold() {
		if (nested || !editing.value) return;
		held.value = { lowest: lowestNow.value, reach: reachNow.value };
		useEventListener(window, ['pointerup', 'pointercancel'], () => (held.value = null), { once: true });
	}

	const grid = computed(() => {
		const step = editor.step.value;
		// no grid: step 0.1 (useEditor); size 5 is 0.5
		if (!editing.value || step < 0.5) return undefined;
		return {
			height: `${reach.value}%`,
			// the layer is taller than the box: its rows keep the box's step
			backgroundSize: `${step}% ${(step * 100) / reach.value}%`,
			backgroundImage: 'linear-gradient(to right, color-mix(in oklch, var(--ui-text) 9%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklch, var(--ui-text) 9%, transparent) 1px, transparent 1px)',
		};
	});
	function onPointerDown(event: PointerEvent) {
		const empty = event.target === event.currentTarget || (event.target as HTMLElement).dataset.grid !== undefined;
		if (!editing.value || !empty) return;
		if (nested) {
			(event as PointerEvent & { fnContainer?: string }).fnContainer = props.container;
		} else {
			editor.clearSelection();
			editor.setTarget(props.container);
		}
	}
</script>

<script lang="ts">
	const nestedKey = Symbol('nested canvas') as InjectionKey<boolean>;
</script>

<template>
	<!-- data-vaul-no-drag: in a bottom sheet (Picker) dragging a slider mustn't drag the sheet -->
	<div class="size-full" :class="!nested && 'p-3'">
		<div
			ref="box" data-vaul-no-drag class="relative isolate size-full" :data-container="container" :class="editing && 'pointer-events-auto'"
			@pointerdown.capture="hold" @pointerdown="onPointerDown">
			<div v-if="grid" data-grid class="absolute inset-x-0 top-0 -z-10" :style="grid"/>
			<FhemComponent v-for="component in components" :key="component.UID" :component="component" :container="container"/>
			<!-- a room scrolled to its end leaves room below its lowest component, so a floating bar can't cover it -->
			<div v-if="!nested && lowest > 100" aria-hidden="true" class="pointer-events-none absolute left-0 h-24 w-px" :style="{ top: `${lowest}%` }"/>
		</div>
	</div>
</template>
