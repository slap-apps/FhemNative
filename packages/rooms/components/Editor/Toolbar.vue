<script setup lang="ts">
	// The dock while editing: leave (discard / done), undo and redo, add, and menus for the selection and the room.
	// Mounted only while editing, with the keyboard shortcuts and the editor's sheets. `room`: the shown room's UID;
	// the default slot holds the host's own buttons (the app's rooms list), with `size` for them.
	const props = defineProps<{ room: string }>();
	const editor = useEditor();
	const actions = useEditorActions(() => props.room);
	actions.shortcuts();
	const { t } = useI18n();
	const count = computed(() => editor.selection.value.length);
	// smaller buttons on small phones, so the bar fits; the host's buttons in the slot get the size too
	const small = useMediaQuery('(max-width: 419px)');
	const size = computed(() => (small.value ? 'md' as const : 'lg' as const));
</script>

<template>
	<div class="pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full border border-default bg-accented p-1 min-[420px]:p-1.5 shadow-[0_10px_30px_-8px_rgb(0_0_0/0.45)]">
		<UButton icon="i-lucide-x" color="neutral" variant="ghost" :size="size" :aria-label="t('editor.cancel')" @click="editor.cancel()"/>
		<UButton icon="i-lucide-undo-2" color="neutral" variant="ghost" :size="size" :disabled="!editor.canUndo.value" :aria-label="t('editor.undo')" @click="editor.undo()"/>
		<UButton icon="i-lucide-redo-2" color="neutral" variant="ghost" :size="size" :disabled="!editor.canRedo.value" :aria-label="t('editor.redo')" @click="editor.redo()"/>
		<i class="mx-1 h-6 w-px flex-none bg-(--ui-border)"/>
		<slot :size="size"/>
		<UDropdownMenu :items="actions.selection.value" :content="{ side: 'top' }">
			<UButton
				icon="i-lucide-square-dashed-mouse-pointer" color="neutral" variant="soft" :size="size" :disabled="!count"
				:label="count ? String(count) : undefined" :aria-label="t('editor.selection', count)"/>
		</UDropdownMenu>
		<UDropdownMenu :items="actions.general.value" :content="{ side: 'top' }">
			<UButton icon="i-lucide-ellipsis" color="neutral" variant="soft" :size="size" :aria-label="t('editor.more')"/>
		</UDropdownMenu>
		<UButton icon="i-lucide-plus" color="neutral" variant="soft" :size="size" :aria-label="t('editor.add')" @click="actions.add()"/>
		<UButton icon="i-lucide-check" :size="size" :label="t('editor.done')" :ui="{ label: 'max-[400px]:sr-only' }" @click="editor.finish()"/>
	</div>
	<EditorComponentSheet/>
	<EditorRoomSheet/>
	<EditorDetailsSheet/>
	<EditorImportSheet/>
</template>
