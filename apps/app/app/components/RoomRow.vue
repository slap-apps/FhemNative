<script setup lang="ts">
	import type { Room } from '@org/fhem';

	// One room in the room list: icon, name and component count; picks the room, or while editing has a pencil.
	defineProps<{ room: Room, current: boolean, editing: boolean, nested?: boolean }>();
	const emit = defineEmits<{ pick: [], edit: [] }>();
	const { t } = useI18n();
</script>

<template>
	<button type="button" class="flex min-w-0 flex-1 items-center gap-3.5 py-3 text-left" :class="editing ? 'pl-1.5 pr-2' : 'px-4'" @click="emit('pick')">
		<span class="flex flex-none items-center justify-center rounded-full" :class="[current ? 'bg-inverted text-inverted' : 'bg-default', nested ? 'size-8' : 'size-10']">
			<UIcon :name="iconName(room.icon)" class="size-5"/>
		</span>
		<span class="min-w-0 flex-1">
			<b class="block truncate text-[15px] font-medium" :class="current && 'text-primary'">{{ room.name }}</b>
			<span class="block text-xs text-muted">{{ t('rooms.components', room.components.length) }}</span>
		</span>
		<UIcon v-if="!editing" name="i-lucide-chevron-right" class="size-5 text-muted"/>
	</button>
	<UButton
		v-if="editing" color="neutral" variant="ghost" icon="i-lucide-pencil" class="mr-2"
		:aria-label="t('rooms.edit', { name: room.name })" @click="emit('edit')"/>
</template>
