<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';
	import type { Component } from 'vue';
	import { definitions } from '../../definitions';

	// One stored component, its inputs completed with the defaults, drawn by the file named like it ('Color Picker' →
	// ColorPicker.vue). While editing: a tap selects it (Ctrl/Cmd/Shift adds), dragging moves the selection, the corner
	// handles resize, in grid steps. Its controls don't react then, except a selected container's own (tabs, popup
	// button), so its pages can be reached; components inside a container handle their taps themselves.
	const props = defineProps<{ component: FhemComponentSettings, container: string }>();
	const editor = useEditor();
	// in the settings form's live preview a component is shown as outside editing
	const inPreview = inject(previewKey, false);
	const editing = computed(() => editor.editing.value && !inPreview);

	const view = computed(() => viewFor(props.component.name));
	const inputs = computed(() => resolveInputs(props.component));
	const place = computed(() => {
		const { top, left, width, height, zIndex } = props.component.position;
		return { top, left, width, height, zIndex };
	});
	const isContainer = computed(() => !!props.component.components);
	const selected = computed(() => editing.value && editor.selection.value.includes(props.component.UID));

	const root = ref<HTMLElement>();
	/** a corner: which edges it pulls (-1 the left/top one, 1 the right/bottom one) */
	type Corner = { x: -1 | 1, y: -1 | 1 };
	const corners: (Corner & { class: string, cursor: string })[] = [
		{ x: -1, y: -1, class: '-top-2.5 -left-2.5', cursor: 'cursor-nwse-resize' },
		{ x: 1, y: -1, class: '-top-2.5 -right-2.5', cursor: 'cursor-nesw-resize' },
		{ x: -1, y: 1, class: '-bottom-2.5 -left-2.5', cursor: 'cursor-nesw-resize' },
		{ x: 1, y: 1, class: '-right-2.5 -bottom-2.5', cursor: 'cursor-nwse-resize' },
	];
	let gesture: null | { x: number, y: number, box: DOMRect, moved: boolean, start: Map<string, Record<'top' | 'left' | 'width' | 'height', number>>, resize: Corner | null } = null;

	function boxOf(c: FhemComponentSettings) {
		return { top: percent(c.position.top), left: percent(c.position.left), width: percent(c.position.width), height: percent(c.position.height) };
	}
	function begin(event: PointerEvent, resize: Corner | null) {
		const canvas = root.value?.parentElement;
		if (!canvas || event.button !== 0) return;
		const additive = event.ctrlKey || event.metaKey || event.shiftKey;
		if (resize || !selected.value || additive) editor.select(props.component.UID, props.container, additive && !resize);
		// moving takes every selected component of this container along; resizing only this one
		const list = findContainer(editor.rooms.value, props.container) ?? [];
		const moving = resize ? [props.component] : list.filter((c) => editor.selection.value.includes(c.UID));
		gesture = { x: event.clientX, y: event.clientY, box: canvas.getBoundingClientRect(), moved: false, resize, start: new Map(moving.map((c) => [c.UID, boxOf(c)])) };
		// the gesture follows the pointer on the whole window (no pointer capture: a tap stays a click on what was tapped,
		// a container's own button, a picker's or popup's opener; and a fast drag that leaves the component isn't lost)
		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
	}
	// a container's own controls (tabs, the popup's button) work once it is selected, unless the tap was a drag
	let swallowClick = false;
	// the innermost component handles a press; the ones around it see it marked. Not stopPropagation: the document has
	// to see it, or an open menu (right-click, toolbar) wouldn't close on a press outside it
	type Marked = PointerEvent & { fnHandled?: boolean, fnContainer?: string };
	function claim(event: PointerEvent) {
		if ((event as Marked).fnHandled) return false;
		(event as Marked).fnHandled = true;
		return true;
	}
	// a press inside the page of a container that isn't selected: a tap selects the container (and puts new components
	// on that page), a drag is left to the container itself (a swiper swipes) and doesn't move it
	let pendingTap: null | { x: number, y: number, inner: string } = null;
	function onPointerDown(event: PointerEvent) {
		if (!editing.value || !claim(event)) return;
		const inner = (event as Marked).fnContainer;
		if (inner && !selected.value) {
			if (event.button === 0) pendingTap = { x: event.clientX, y: event.clientY, inner };
			return;
		}
		const control = isContainer.value && (event.target as HTMLElement).closest('button, a, input, select, [role="tab"]');
		swallowClick = !selected.value;
		if (!control) event.preventDefault();
		begin(event, null);
		// a press on a selected container's empty inside also puts new components inside it
		if (inner) editor.setTarget(inner);
	}
	function onClick(event: MouseEvent) {
		if (pendingTap && editing.value) {
			const tap = pendingTap;
			pendingTap = null;
			if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 6) {
				editor.select(props.component.UID, props.container, event.ctrlKey || event.metaKey || event.shiftKey);
				editor.setTarget(tap.inner);
			}
			event.stopPropagation();
			event.preventDefault();
			return;
		}
		if (editing.value && swallowClick) {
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
				// the dragged corner's edges move, the opposite ones stay; never below the definition's minimum size
				const dims = definitions[props.component.name]?.dimensions ?? { minX: 20, minY: 20 };
				const minW = (dims.minX / gesture.box.width) * 100, minH = (dims.minY / gesture.box.height) * 100;
				const right = b.left + b.width, bottom = b.top + b.height;
				const next: Partial<Record<'top' | 'left' | 'width' | 'height', number>> = {};
				if (gesture.resize.x === 1) next.width = Math.min(100 - b.left, Math.max(minW, b.width + dx));
				else {
					next.left = editor.snap(Math.min(right - minW, Math.max(0, b.left + dx)));
					next.width = right - next.left;
				}
				if (gesture.resize.y === 1) next.height = Math.max(minH, b.height + dy);
				else {
					next.top = editor.snap(Math.min(bottom - minH, Math.max(0, b.top + dy)));
					next.height = bottom - next.top;
				}
				editor.place(uid, next);
			} else {
				editor.place(uid, { left: Math.min(100 - b.width, Math.max(0, b.left + dx)), top: Math.max(0, b.top + dy) });
			}
		}
	}
	function onPointerUp() {
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerUp);
		if (gesture?.moved) {
			editor.commit();
			swallowClick = true;
		}
		gesture = null;
	}
	onBeforeUnmount(() => gesture && onPointerUp());
	/** a double click opens the settings (the innermost component's) */
	function onDoubleClick() {
		if (!editing.value) return;
		// the component the settings are for is the selected one (a container's page tap may not have selected it)
		editor.select(props.component.UID, props.container);
		editor.panels.component = { mode: 'edit', uid: props.component.UID };
	}
	function onContextMenu(event: MouseEvent) {
		// the context menu acts on the selection: a right click on an unselected component selects it first; one on the
		// empty space of a container's page is about that page (ContextMenu.vue)
		const marked = event as MouseEvent & { fnHandled?: boolean };
		if (!editing.value || marked.fnHandled || emptyPageOf(event.target as Element)) return;
		marked.fnHandled = true; // the components around this one leave it alone (the menu still has to see the event)
		if (!selected.value) editor.select(props.component.UID, props.container);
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
		:class="editing && ['touch-none select-none rounded-[14px]', selected ? 'outline-2 outline-offset-2 outline-primary' : 'outline-1 outline-(--ui-border) hover:outline-(--ui-border-accented)']"
		@pointerdown="onPointerDown" @click.capture="onClick" @dblclick.stop="onDoubleClick" @contextmenu="onContextMenu">
		<!-- a group moves as one: its components are edited after ungrouping -->
		<div class="size-full" :inert="editing && (!isContainer || component.name === 'Grouper')">
			<component :is="view" v-if="view" :uid="component.UID" :inputs="inputs" v-bind="component.components && { containers: component.components }"/>
			<FhemState v-else state="unknown" :label="component.name"/>
		</div>
		<!-- selected: a light primary veil on top of the frame -->
		<div v-if="selected" class="pointer-events-none absolute inset-0 z-[998] rounded-[14px] bg-primary/12"/>
		<template v-if="selected && editor.selection.value.length === 1">
			<button
				v-for="corner in corners" :key="corner.class" type="button" :aria-label="$t('editor.resize')"
				class="absolute z-[999] size-5 touch-none rounded-full border-2 border-(--ui-bg) bg-primary" :class="[corner.class, corner.cursor]"
				@pointerdown.prevent="claim($event) && begin($event, corner)"/>
		</template>
	</div>
</template>
