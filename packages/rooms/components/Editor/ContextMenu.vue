<script setup lang="ts">
	// The right-click menu over a room while editing (the old context menu): the selection's actions, then adding and
	// the room's. Outside editing the browser's own menu shows.
	const props = defineProps<{ room: string }>();
	const editor = useEditor();
	const actions = useEditorActions(() => props.room);
	const items = computed(() => [...actions.selection.value, ...actions.general.value]);
</script>

<template>
	<UContextMenu :items="items" :disabled="!editor.editing.value">
		<slot/>
	</UContextMenu>
</template>
