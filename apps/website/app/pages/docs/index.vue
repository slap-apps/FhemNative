<script setup lang="ts">
	// /docs has no page of its own: the first one is the start
	await navigateTo(useLocalePath()('/docs/getting-started'), { redirectCode: 301 });
</script>

<template>
	<div/>
</template>
