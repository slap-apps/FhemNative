<script setup lang="ts">
	import type { Room } from '@org/fhem';

	// The rooms, opened from the dock. Picking one shows it and closes the sheet. Rooms a group lists (useRoomAsGroup,
	// groupRooms [{ID, name}] by room ID) show under it instead of on their own (old getStructuredRoomList). While
	// editing, the list is the editor's draft, each room can be edited and new ones added.
	const open = defineModel<boolean>('open', { required: true });
	const { rooms: saved, current, currentUID } = useRooms();
	const { editing, rooms: draft, panels } = useEditor();
	const { t } = useI18n();

	const rooms = computed(() => (editing.value ? draft.value : saved.value));
	const members = (group: Room) => ((group.groupRooms ?? []) as { ID?: number }[])
		.map((m) => rooms.value.find((r) => r !== group && r.ID === m?.ID))
		.filter((r): r is Room => !!r);
	const list = computed(() => {
		const grouped = new Set(rooms.value.flatMap(members));
		return rooms.value.filter((r) => !grouped.has(r)).flatMap((room) => [{ room, nested: false }, ...members(room).map((m) => ({ room: m, nested: true }))]);
	});

	function pick(uid: string) {
		currentUID.value = uid;
		open.value = false;
	}
	function edit(room: typeof panels.room) {
		panels.room = room;
		open.value = false;
	}
</script>

<template>
	<Sheet v-model:open="open" :title="t('rooms.title')" :subtitle="t('rooms.subtitle', rooms.length)">
		<ul class="overflow-hidden rounded-[22px] bg-accented">
			<li v-for="{ room, nested } in list" :key="room.UID" class="flex items-center not-first:border-t not-first:border-default" :class="nested && 'pl-7'">
				<button type="button" class="flex min-w-0 flex-1 items-center gap-3.5 px-4 py-3 text-left" @click="pick(room.UID)">
					<span class="flex flex-none items-center justify-center rounded-full" :class="[room.UID === current?.UID ? 'bg-inverted text-inverted' : 'bg-default', nested ? 'size-8' : 'size-10']">
						<UIcon :name="iconName(room.icon)" class="size-5"/>
					</span>
					<span class="min-w-0 flex-1">
						<b class="block truncate text-[15px] font-medium" :class="room.UID === current?.UID && 'text-primary'">{{ room.name }}</b>
						<span class="block text-xs text-muted">{{ t('rooms.components', room.components.length) }}</span>
					</span>
					<UIcon v-if="!editing" name="i-lucide-chevron-right" class="size-5 text-muted"/>
				</button>
				<UButton
					v-if="editing" color="neutral" variant="ghost" icon="i-lucide-pencil" class="mr-2"
					:aria-label="t('rooms.edit', { name: room.name })" @click="edit({ mode: 'edit', uid: room.UID })"/>
			</li>
			<li v-if="editing" class="border-t border-default">
				<button type="button" class="flex w-full items-center gap-2 py-3.5 pl-5 text-[15px] font-medium text-primary" @click="edit({ mode: 'new' })">
					<UIcon name="i-lucide-plus" class="size-4"/>{{ t('rooms.new') }}
				</button>
			</li>
		</ul>
	</Sheet>
</template>
