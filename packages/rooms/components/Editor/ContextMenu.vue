<script setup lang="ts">
	// The right-click menu over a room while editing, for what was clicked: on a component its
	// selection's actions (it gets selected first, Component.vue), on empty space (the room's or a container page's)
	// adding, pasting and the room's, aimed at that space. Outside editing the browser's own menu shows.
	// While it is open nothing scrolls, so it stays where it was opened, like the system's menus.
	const props = defineProps<{ room: string }>();
	const editor = useEditor();
	const actions = useEditorActions(() => props.room);
	const onComponent = ref(false);
	const open = ref(false);
	function onContextMenu(event: MouseEvent) {
		const page = emptyPageOf(event.target as Element);
		onComponent.value = !page && !!(event.target as HTMLElement).closest('[data-uid]');
		if (onComponent.value) return;
		editor.clearSelection();
		if (page) editor.setTarget(page);
	}
	const items = computed(() => (onComponent.value ? actions.selection.value : actions.general.value));
	const hold = (event: Event) => open.value && event.preventDefault();
	useEventListener(window, 'wheel', hold, { passive: false });
	useEventListener(window, 'touchmove', hold, { passive: false });
</script>

<template>
	<UContextMenu :items="items" :disabled="!editor.editing.value" @update:open="open = $event">
		<div class="size-full" @contextmenu.capture="onContextMenu">
			<slot/>
		</div>
	</UContextMenu>
</template>
