<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';

	// A room's or a container's components, each placed in percent of this box. The box's size comes from where it
	// sits (the room page, a container component); components past 100% make the scrolling parent scroll.
	defineProps<{ components: FhemComponentSettings[] }>();
</script>

<template>
	<div class="relative size-full">
		<FhemComponent v-for="component in components" :key="component.UID" :component="component"/>
	</div>
</template>
