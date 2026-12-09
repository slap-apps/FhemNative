<script setup lang="ts">
	// PageContainer that lets things stick out (sticky headers, shadows): the frame of every page without a room.
	withDefaults(defineProps<{ padding?: 'md' | 'lg' }>(), { padding: 'md' });
</script>

<template>
	<PageContainer :padding="padding">
		<slot/>
	</PageContainer>
</template>
