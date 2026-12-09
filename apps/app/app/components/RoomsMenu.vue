<script setup lang="ts">
	// The side menu from the right (navigation "menu"): the rooms, then the settings. Editing starts from the header.
	// Below the header, whose MenuToggle opens and closes it; Escape closes it too.
	const open = defineModel<boolean>('open', { required: true });
	const { rooms } = useRooms();
	const { t } = useI18n();

	onKeyStroke('Escape', () => (open.value = false));
</script>

<template>
	<SidePane v-model:open="open" below-header :title="t('rooms.title')" :subtitle="t('rooms.subtitle', rooms.length)" :close-label="t('rooms.close')">
		<RoomList @done="open = false"/>
		<div class="overflow-hidden rounded-[22px] bg-accented">
			<SettingsRow :title="t('settings.title')" @click="open = false; navigateTo('/settings')">
				<UIcon name="i-lucide-settings-2" class="size-5 flex-none text-muted"/>
			</SettingsRow>
		</div>
	</SidePane>
</template>
