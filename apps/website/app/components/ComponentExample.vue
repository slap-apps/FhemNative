<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';

	// One stored example, live against the demo's FHEM, at the size it has in a phone-sized room.
	const props = defineProps<{ component: FhemComponentSettings }>();
	const size = computed(() => exampleSize(props.component));
	const filled = computed(() => ({ ...props.component, position: { top: '0%', left: '0%', width: '100%', height: '100%', zIndex: 1 } }));
</script>

<template>
	<div class="relative max-w-full" :style="{ width: `${size.width}px`, height: `${size.height}px` }" :data-container="`example-${component.UID}`">
		<FhemComponent :component="filled" :container="`example-${component.UID}`"/>
	</div>
</template>
