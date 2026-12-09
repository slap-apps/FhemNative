<script setup lang="ts">
	// The rooms, opened from the dock (navigation "dock").
	const open = defineModel<boolean>('open', { required: true });
	const { rooms } = useRooms();
	const { t } = useI18n();
</script>

<template>
	<Sheet v-model:open="open" :title="t('rooms.title')" :subtitle="t('rooms.subtitle', rooms.length)">
		<RoomList @done="open = false"/>
	</Sheet>
</template>
