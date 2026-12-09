<script lang="ts" setup>
	// The page's content box: up to 1600px wide, centred, with Nuxt UI's container padding.
	withDefaults(defineProps<{ padding?: 'md' | 'lg' }>(), { padding: 'md' });
</script>

<template>
	<UContainer as="section" class="max-w-400" :class="{ 'px-4 sm:px-8 lg:px-16': padding === 'lg' }">
		<slot/>
	</UContainer>
</template>
