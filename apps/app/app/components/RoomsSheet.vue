<script setup lang="ts">
	// The rooms, opened from the dock. Picking one shows it and closes the sheet.
	// shortcut: a flat list; room groups (useRoomAsGroup, groupRooms) come with the room editor (MIGRATION.md, phase 5)
	const open = defineModel<boolean>('open', { required: true });
	const { rooms, current, currentUID } = useRooms();
	const { t } = useI18n();

	function pick(uid: string) {
		currentUID.value = uid;
		open.value = false;
	}
</script>

<template>
	<Sheet v-model:open="open" :title="t('rooms.title')" :subtitle="t('rooms.subtitle', rooms.length)">
		<ul class="overflow-hidden rounded-[22px] bg-accented">
			<li v-for="room in rooms" :key="room.UID" class="not-first:border-t not-first:border-default">
				<button type="button" class="flex w-full items-center gap-3.5 px-4 py-3 text-left" @click="pick(room.UID)">
					<span class="flex size-10 flex-none items-center justify-center rounded-full" :class="room.UID === current?.UID ? 'bg-inverted text-inverted' : 'bg-default'">
						<UIcon name="i-lucide-house" class="size-5"/>
					</span>
					<span class="min-w-0 flex-1">
						<b class="block truncate text-[15px] font-medium" :class="room.UID === current?.UID && 'text-primary'">{{ room.name }}</b>
						<span class="block text-xs text-muted">{{ t('rooms.components', room.components.length) }}</span>
					</span>
					<UIcon name="i-lucide-chevron-right" class="size-5 text-muted"/>
				</button>
			</li>
		</ul>
	</Sheet>
</template>
