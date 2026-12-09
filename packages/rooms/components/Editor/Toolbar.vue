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
	// smaller buttons when the bar has little room (a small phone, the website's phone frame), so it fits; measured on
	// the space the host gives the bar, not the window. The host's buttons in the slot get the size too.
	const space = useTemplateRef('space');
	const { width } = useElementSize(space);
	const small = computed(() => width.value > 0 && width.value < 392);
	const tight = computed(() => width.value > 0 && width.value < 372);
	const size = computed(() => (small.value ? 'md' as const : 'lg' as const));
</script>

<template>
	<!-- the space the host gives the bar, measured for the size -->
	<div ref="space" class="flex w-full min-w-0 justify-center">
		<div class="pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full border border-default bg-accented shadow-[0_10px_30px_-8px_rgb(0_0_0/0.45)]" :class="small ? 'p-1' : 'p-1.5'">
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
			<UButton icon="i-lucide-check" :size="size" :label="t('editor.done')" :ui="{ label: tight ? 'sr-only' : '' }" @click="editor.finish()"/>
		</div>
	</div>
	<EditorComponentSheet/>
	<EditorRoomSheet/>
	<EditorDetailsSheet/>
	<EditorImportSheet/>
</template>
