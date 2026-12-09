<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Box Container: a card holding page 0. Its area is the box below the 40px header row (the whole box without it).
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);

	const box = computed(() => ({
		borderRadius: corners(i.value),
		clipPath: i.value.customNotch && i.value.notchDefinition ? `polygon(${i.value.notchDefinition})` : undefined,
	}));
	const header = computed(() => ({
		background: i.value.headerColor || undefined,
		textAlign: i.value.headerPosition,
		fontWeight: i.value.headerStyle.startsWith('thin') ? 100 : i.value.headerStyle.startsWith('bold') ? 600 : 400,
		fontStyle: i.value.headerStyle.includes('italic') ? 'italic' : 'normal',
	}));
</script>

<template>
	<div class="flex size-full flex-col bg-elevated" :style="box">
		<p v-if="i.showHeader" class="h-10 flex-none truncate rounded-t-[inherit] px-4 text-xs leading-10 text-muted" :style="header">{{ i.headline }}</p>
		<!-- a page taller than the box scrolls -->
		<div class="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto" :class="i.showHeader ? 'rounded-b-[inherit]' : 'rounded-[inherit]'" :style="{ background: i.backgroundColor || undefined }">
			<RoomCanvas :components="containers?.[0]?.components ?? []" :container="containers?.[0]?.containerUID ?? uid"/>
		</div>
	</div>
</template>
