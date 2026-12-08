<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';
	import type { Component } from 'vue';
	import { definitions } from '../../definitions';

	// One stored component: placed where the room says (percent of the room or container, as the old app stored it),
	// its inputs completed with the definition's defaults, drawn by the file named like it ('Color Picker' →
	// ColorPicker.vue), loaded when first needed.
	// While editing: a tap selects it (Ctrl/Cmd/Shift adds), dragging moves the selection, the corner handle resizes,
	// in grid steps (old moveManager). Its controls don't react then, except a selected container's own (tabs, popup
	// button), so its pages can be reached; components inside a container handle their taps themselves.
	const props = defineProps<{ component: FhemComponentSettings, container: string }>();
	const editor = useEditor();

	const view = computed(() => viewFor(props.component.name));
	const inputs = computed(() => resolveInputs(props.component));
	const place = computed(() => {
		const { top, left, width, height, zIndex } = props.component.position;
		return { top, left, width, height, zIndex };
	});
	const isContainer = computed(() => !!props.component.components);
	const selected = computed(() => editor.editing.value && editor.selection.value.includes(props.component.UID));

	const root = ref<HTMLElement>();
	let gesture: null | { x: number, y: number, box: DOMRect, moved: boolean, start: Map<string, Record<'top' | 'left' | 'width' | 'height', number>>, resize: boolean } = null;

	function boxOf(c: FhemComponentSettings) {
		return { top: percent(c.position.top), left: percent(c.position.left), width: percent(c.position.width), height: percent(c.position.height) };
	}
	function begin(event: PointerEvent, resize: boolean) {
		const canvas = root.value?.parentElement;
		if (!canvas || event.button !== 0) return;
		const additive = event.ctrlKey || event.metaKey || event.shiftKey;
		if (resize || !selected.value || additive) editor.select(props.component.UID, props.container, additive && !resize);
		// moving takes every selected component of this container along; resizing only this one
		const list = findContainer(editor.rooms.value, props.container) ?? [];
		const moving = resize ? [props.component] : list.filter((c) => editor.selection.value.includes(c.UID));
		gesture = { x: event.clientX, y: event.clientY, box: canvas.getBoundingClientRect(), moved: false, resize, start: new Map(moving.map((c) => [c.UID, boxOf(c)])) };
		root.value!.setPointerCapture(event.pointerId);
	}
	// a container's own controls (tabs, the popup's button) work once it is selected, unless the tap was a drag
	let swallowClick = false;
	function onPointerDown(event: PointerEvent) {
		if (!editor.editing.value) return;
		const control = isContainer.value && (event.target as HTMLElement).closest('button, a, input, select, [role="tab"]');
		swallowClick = !selected.value;
		event.stopPropagation();
		if (!control) event.preventDefault();
		begin(event, false);
		// a tap on a container's empty inside selects the container and puts new components inside it
		const inner = (event as PointerEvent & { fnContainer?: string }).fnContainer;
		if (inner) editor.setTarget(inner);
	}
	function onClick(event: MouseEvent) {
		if (editor.editing.value && swallowClick) {
			event.stopPropagation();
			event.preventDefault();
		}
		swallowClick = false;
	}
	function onPointerMove(event: PointerEvent) {
		if (!gesture) return;
		const dx = ((event.clientX - gesture.x) / gesture.box.width) * 100;
		const dy = ((event.clientY - gesture.y) / gesture.box.height) * 100;
		if (!gesture.moved && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 4) return;
		gesture.moved = true;
		for (const [uid, b] of gesture.start) {
			if (gesture.resize) {
				const dims = definitions[props.component.name]?.dimensions ?? { minX: 20, minY: 20 };
				const minW = (dims.minX / gesture.box.width) * 100, minH = (dims.minY / gesture.box.height) * 100;
				editor.place(uid, { width: Math.min(100 - b.left, Math.max(minW, b.width + dx)), height: Math.max(minH, b.height + dy) });
			} else {
				editor.place(uid, { left: Math.min(100 - b.width, Math.max(0, b.left + dx)), top: Math.max(0, b.top + dy) });
			}
		}
	}
	function onPointerUp() {
		if (gesture?.moved) {
			editor.commit();
			swallowClick = true;
		}
		gesture = null;
	}
	function onContextMenu() {
		// the context menu acts on the selection: a right click on an unselected component selects it first
		if (editor.editing.value && !selected.value) editor.select(props.component.UID, props.container);
	}
</script>

<script lang="ts">
	const files = import.meta.glob<Component>(['./*.vue', '!./Component.vue', '!./State.vue'], { import: 'default' });
	const views = new Map<string, Component | null>();
	function viewFor(name: string): Component | null {
		if (!views.has(name)) {
			const load = files[`./${name.replace(/\s+/g, '')}.vue`];
			views.set(name, load ? defineAsyncComponent(load) : null);
		}
		return views.get(name)!;
	}
</script>

<template>
	<div
		ref="root" class="absolute" :style="place" :data-component="component.name" :data-uid="component.UID"
		:class="editor.editing.value && ['touch-none select-none', selected ? 'outline-2 outline-offset-2 outline-primary' : 'outline-1 outline-offset-1 outline-dashed outline-(--ui-border-accented)']"
		@pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp" @click.capture="onClick" @contextmenu="onContextMenu">
		<!-- a group moves as one: its components are edited after ungrouping, as in the old app -->
		<div class="size-full" :inert="editor.editing.value && (!isContainer || component.name === 'Grouper')">
			<component :is="view" v-if="view" :uid="component.UID" :inputs="inputs" :containers="component.components"/>
			<FhemState v-else state="unknown" :label="component.name"/>
		</div>
		<button
			v-if="selected && editor.selection.value.length === 1" type="button" :aria-label="$t('editor.resize')"
			class="absolute -right-2.5 -bottom-2.5 z-[999] size-5 cursor-nwse-resize touch-none rounded-full border-2 border-(--ui-bg) bg-primary"
			@pointerdown.stop.prevent="begin($event, true)"/>
	</div>
</template>
