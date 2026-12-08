<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';

	// A room's or a container's components, each placed in percent of this box. The box's size comes from where it
	// sits (the room page, a container component); components past 100% make the scrolling parent scroll.
	// `container` is the room's UID or the container page's containerUID: the editor places components by it.
	// While editing, the grid shows, and a tap on empty space makes this the place for new components; in the room it
	// also clears the selection, in a container it goes on to the container component, which selects that.
	const props = defineProps<{ components: FhemComponentSettings[], container: string }>();
	const editor = useEditor();
	const nested = inject(nestedKey, false);
	provide(nestedKey, true);

	const grid = computed(() => editor.editing.value && editor.step.value >= 1 ? `${editor.step.value}% ${editor.step.value}%` : undefined);
	function onPointerDown(event: PointerEvent) {
		if (!editor.editing.value || event.target !== event.currentTarget) return;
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
	<div
		class="relative isolate size-full" :data-container="container" :class="editor.editing.value && 'pointer-events-auto'"
		:style="grid && { backgroundSize: grid, backgroundImage: 'linear-gradient(to right, color-mix(in oklch, var(--ui-text) 9%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklch, var(--ui-text) 9%, transparent) 1px, transparent 1px)' }"
		@pointerdown="onPointerDown">
		<FhemComponent v-for="component in components" :key="component.UID" :component="component" :container="container"/>
	</div>
</template>
