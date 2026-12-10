<script setup lang="ts">
	import type { Room } from '@org/fhem';

	// The rooms, in the dock's sheet and in the side menu. Picking one shows it and emits `done` (the host closes).
	// Rooms a group lists (useRoomAsGroup, groupRooms [{ID, name}] by room ID) show under it instead of on their own.
	// While editing, the list is the editor's draft: each room can be edited, new ones added, and the order changed by
	// the grip (a group's rooms move with it, and reorder among themselves). The order goes into the draft, one undo
	// step per move, and is saved with the rest when editing ends.
	const emit = defineEmits<{ done: [] }>();
	const { rooms: saved, current, currentUID } = useRooms();
	const editor = useEditor();
	const { editing, rooms: draft, panels } = editor;
	const { t } = useI18n();
	const reorder = useReorder();

	const rooms = computed(() => (editing.value ? draft.value : saved.value));
	const membersOf = (group: Room) => ((group.groupRooms ?? []) as { ID?: number }[])
		.map((m) => rooms.value.find((r) => r !== group && r.ID === m?.ID))
		.filter((r): r is Room => !!r);

	// the lists the grips reorder in place while dragging; rebuilt from the rooms whenever no drag is under way
	const tops = ref<Room[]>([]);
	const members = ref<Record<string, Room[]>>({});
	watchEffect(() => {
		if (reorder.dragging.value) return;
		const grouped = new Set(rooms.value.flatMap(membersOf));
		tops.value = rooms.value.filter((r) => !grouped.has(r));
		members.value = Object.fromEntries(tops.value.map((room) => [room.UID, membersOf(room)]));
	});
	const storeTops = () => editor.reorderRooms(tops.value.flatMap((room) => [room, ...(members.value[room.UID] ?? [])]).map((room) => room.UID));
	const storeMembers = (group: Room) => editor.reorderGroup(group.UID, (members.value[group.UID] ?? []).map((room) => room.ID));

	function pick(uid: string) {
		currentUID.value = uid;
		emit('done');
	}
	function edit(room: typeof panels.room) {
		panels.room = room;
		emit('done');
	}
	// the drop spot: the row's place, outlined, while its copy follows the pointer. The grips carry data-vaul-no-drag: in
	// the dock's sheet, dragging one moves the room, not the sheet
	const spot = (list: Room[], index: number) => (reorder.isActive(list, index) ? 'rounded-[18px] outline-2 -outline-offset-4 outline-dashed outline-primary/60 bg-primary/5 [&>*]:invisible' : '');
</script>

<template>
	<div class="overflow-hidden rounded-[22px] bg-accented">
		<TransitionGroup tag="ul" move-class="transition-transform duration-200 ease-out">
			<li v-for="(room, index) in tops" :key="room.UID" data-sortable class="not-first:border-t not-first:border-default">
				<div class="flex items-center" :class="spot(tops, index)">
					<button
						v-if="editing" type="button" data-sortable-handle data-vaul-no-drag class="ml-1.5 flex-none cursor-grab touch-none rounded-full p-2 text-muted hover:text-highlighted active:cursor-grabbing"
						:aria-label="t('rooms.move', { name: room.name })" @pointerdown="reorder.start($event, tops, index, storeTops)" @keydown="reorder.key($event, tops, index, storeTops)">
						<UIcon name="i-lucide-grip-vertical" class="block size-4"/>
					</button>
					<RoomRow :room="room" :current="room.UID === current?.UID" :editing="editing" @pick="pick(room.UID)" @edit="edit({ mode: 'edit', uid: room.UID })"/>
				</div>
				<TransitionGroup v-if="members[room.UID]?.length" tag="ul" move-class="transition-transform duration-200 ease-out" class="pl-7" :class="spot(tops, index) && 'invisible'">
					<li v-for="(member, m) in members[room.UID]" :key="member.UID" data-sortable class="flex items-center border-t border-default" :class="spot(members[room.UID]!, m)">
						<button
							v-if="editing" type="button" data-sortable-handle data-vaul-no-drag class="ml-1.5 flex-none cursor-grab touch-none rounded-full p-2 text-muted hover:text-highlighted active:cursor-grabbing"
							:aria-label="t('rooms.move', { name: member.name })"
							@pointerdown="reorder.start($event, members[room.UID]!, m, () => storeMembers(room))" @keydown="reorder.key($event, members[room.UID]!, m, () => storeMembers(room))">
							<UIcon name="i-lucide-grip-vertical" class="block size-4"/>
						</button>
						<RoomRow :room="member" nested :current="member.UID === current?.UID" :editing="editing" @pick="pick(member.UID)" @edit="edit({ mode: 'edit', uid: member.UID })"/>
					</li>
				</TransitionGroup>
			</li>
		</TransitionGroup>
		<div v-if="editing" class="border-t border-default">
			<button type="button" class="flex w-full items-center gap-2 py-3.5 pl-5 text-[15px] font-medium text-primary" @click="edit({ mode: 'new' })">
				<UIcon name="i-lucide-plus" class="size-4"/>{{ t('rooms.new') }}
			</button>
		</div>
	</div>
</template>
