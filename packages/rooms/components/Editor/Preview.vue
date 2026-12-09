<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';

	// The settings form's live preview: one component, drawn as in the room but outside editing (previewKey), filling
	// this box. The host makes it inert, so nothing in it can be operated (no commands to FHEM from a preview).
	defineProps<{ component: FhemComponentSettings }>();
	provide(previewKey, true);
</script>

<template>
	<div class="relative size-full">
		<FhemComponent :component="component" container="preview"/>
	</div>
</template>
