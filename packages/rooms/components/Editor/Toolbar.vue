<script setup lang="ts">
	// The dock while editing: leave (discard / done), undo and redo, add, and menus for the selection and the room.
	// Mounted only while editing, with the keyboard shortcuts and the editor's sheets. `room`: the shown room's UID;
	// the default slot holds the host's own buttons (the app's rooms list).
	const props = defineProps<{ room: string }>();
	const editor = useEditor();
	const actions = useEditorActions(() => props.room);
	actions.shortcuts();
	const { t } = useI18n();
	const count = computed(() => editor.selection.value.length);
</script>

<template>
	<div class="flex items-center gap-0.5 rounded-full border border-default bg-accented p-1.5">
		<UButton icon="i-lucide-x" color="neutral" variant="ghost" size="lg" :aria-label="t('editor.cancel')" @click="editor.cancel()"/>
		<UButton icon="i-lucide-undo-2" color="neutral" variant="ghost" size="lg" :disabled="!editor.canUndo.value" :aria-label="t('editor.undo')" @click="editor.undo()"/>
		<UButton icon="i-lucide-redo-2" color="neutral" variant="ghost" size="lg" :disabled="!editor.canRedo.value" :aria-label="t('editor.redo')" @click="editor.redo()"/>
		<div class="min-w-0 flex-1"/>
		<slot/>
		<UDropdownMenu :items="actions.selection.value" :content="{ side: 'top' }">
			<UButton
				icon="i-lucide-square-dashed-mouse-pointer" color="neutral" variant="soft" size="lg" :disabled="!count"
				:label="count ? String(count) : undefined" :aria-label="t('editor.selection', count)"/>
		</UDropdownMenu>
		<UDropdownMenu :items="actions.general.value" :content="{ side: 'top' }">
			<UButton icon="i-lucide-ellipsis" color="neutral" variant="soft" size="lg" :aria-label="t('editor.more')"/>
		</UDropdownMenu>
		<UButton icon="i-lucide-plus" color="neutral" variant="soft" size="lg" :aria-label="t('editor.add')" @click="actions.add()"/>
		<UButton icon="i-lucide-check" size="lg" :label="t('editor.done')" :ui="{ label: 'max-[400px]:sr-only' }" @click="editor.finish()"/>
	</div>
	<EditorComponentSheet/>
	<EditorRoomSheet/>
	<EditorDetailsSheet/>
	<EditorImportSheet/>
</template>
