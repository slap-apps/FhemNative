<script setup lang="ts">
	import { renderSVG } from 'uqr';

	// A QR code of `value`, dark on white whatever the theme so every scanner reads it; nothing when the text doesn't fit
	// into one (about 2.9 KB).
	const props = defineProps<{ value: string, label: string }>();
	const svg = computed(() => {
		try {
			return renderSVG(props.value, { ecc: 'L', border: 2 });
		} catch {
			return null;
		}
	});
</script>

<template>
	<div v-if="svg" role="img" :aria-label="label" class="w-full max-w-64 overflow-hidden rounded-2xl bg-white [&>svg]:h-auto [&>svg]:w-full" v-html="svg"/>
</template>
