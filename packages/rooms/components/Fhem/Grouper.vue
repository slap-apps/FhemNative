<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Grouper (legacy fhem-grouper): the invisible group the editor's "group" action makes; its components sit in
	// percent of its whole box.
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
</script>

<template>
	<RoomCanvas :components="props.containers?.[0]?.components ?? []" :container="props.containers?.[0]?.containerUID ?? props.uid"/>
</template>
