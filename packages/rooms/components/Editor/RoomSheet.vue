<script setup lang="ts">
	import type { Room } from '@org/fhem';

	// A room's name, icon and group, new or edited (old AddRoomComponent), open while panels.room is set. Groups keep
	// the old format: the group's room lists its members as groupRooms [{ID, name}] (by room ID) with useRoomAsGroup;
	// one level only, so a group can't join another group.
	type GroupEntry = { ID: number, name: string };
	const { panels, rooms, saveRoom, deleteRoom } = useEditor();
	const { t } = useI18n();

	const open = computed({ get: () => !!panels.room, set: (value) => { if (!value) panels.room = null; } });
	// kept while the sheet closes, so its title doesn't flip during the animation
	const editUID = ref<string | null>(null);
	const room = computed(() => rooms.value.find((r) => r.UID === editUID.value));
	const members = (r: Room) => (r.groupRooms ?? []) as GroupEntry[];
	const groupOf = (r: Room) => rooms.value.find((g) => g !== r && members(g).some((m) => m?.ID === r.ID));

	const form = ref({ name: '', icon: 'home', group: 'none' });
	const confirming = ref(false);
	watch(() => panels.room, (value) => {
		if (!value) return;
		editUID.value = value.mode === 'edit' ? value.uid : null;
		form.value = { name: room.value?.name ?? '', icon: room.value?.icon ?? 'home', group: (room.value && groupOf(room.value)?.UID) ?? 'none' };
		confirming.value = false;
	}, { immediate: true });

	// rooms that can take this one: not itself, not in a group; a room that has members stays a top-level group
	const groups = computed(() => {
		if (room.value && members(room.value).length) return [];
		return rooms.value.filter((r) => r !== room.value && !groupOf(r)).map((r) => ({ label: r.name, value: r.UID }));
	});

	function save() {
		const name = form.value.name.trim();
		if (!name) return;
		const ID = room.value?.ID ?? Math.max(-1, ...rooms.value.map((r) => r.ID)) + 1;
		const group = groups.value.length ? form.value.group : 'none';
		for (const r of rooms.value) {
			const joins = r.UID === group;
			if (!joins && !members(r).some((m) => m?.ID === ID)) continue;
			r.groupRooms = [...members(r).filter((m) => m?.ID !== ID), ...(joins ? [{ ID, name }] : [])];
			r.useRoomAsGroup = r.groupRooms.length > 0;
		}
		saveRoom({ ...(room.value ? { UID: room.value.UID } : { ID }), name, icon: form.value.icon });
		open.value = false;
	}
	function remove() {
		if (!room.value || rooms.value.length < 2) return;
		if (!confirming.value) return (confirming.value = true);
		deleteRoom(room.value.UID);
		open.value = false;
	}
</script>

<template>
	<Sheet v-model:open="open" as="form" :title="room ? t('manage.room.edit') : t('manage.room.new')" :subtitle="room?.name" @submit="save">
		<div class="flex flex-col gap-3 rounded-[22px] bg-accented p-4">
			<UFormField :label="t('manage.room.name')">
				<UInput v-model="form.name" required :placeholder="t('manage.room.namePlaceholder')" class="w-full" size="lg"/>
			</UFormField>
			<UFormField :label="t('manage.room.icon')">
				<EditorIconSelect v-model="form.icon" :label="t('manage.room.icon')" class="w-full"/>
			</UFormField>
			<UFormField v-if="groups.length" :label="t('manage.room.group')" :description="t('manage.room.groupHint')">
				<USelect v-model="form.group" :items="[{ label: t('manage.room.noGroup'), value: 'none' }, ...groups]" class="w-full" size="lg"/>
			</UFormField>
		</div>
		<p v-if="confirming" class="px-2 text-sm text-error">{{ t('manage.room.deleteHint') }}</p>
		<template #actions>
			<UButton v-if="room" color="error" variant="ghost" size="lg" :disabled="rooms.length < 2" @click="remove">
				{{ confirming ? t('manage.room.confirmDelete') : t('manage.room.delete') }}
			</UButton>
			<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ t('manage.room.cancel') }}</UButton>
			<UButton type="submit" size="lg" :disabled="!form.name.trim()">{{ room ? t('manage.room.save') : t('manage.room.create') }}</UButton>
		</template>
	</Sheet>
</template>
