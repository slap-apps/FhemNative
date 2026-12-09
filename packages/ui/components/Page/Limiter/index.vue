<script setup lang="ts">
	// PageContainer that clips what sticks out sideways.
	withDefaults(defineProps<{ padding?: 'md' | 'lg' }>(), { padding: 'md' });
</script>

<template>
	<PageContainer :padding="padding" class="overflow-x-hidden">
		<slot/>
	</PageContainer>
</template>
