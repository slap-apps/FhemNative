<script setup lang="ts">
	// The demo on its own page, laid out like the app on phones and on desktops. Rendered in the browser only (routeRules
	// in nuxt.config.ts).
	definePageMeta({ layout: false });
	const { t } = useI18n();
	useHead({ title: () => t('demo.title') });
</script>

<template>
	<main class="h-dvh bg-default pb-[env(safe-area-inset-bottom)] text-default">
		<DemoRooms page/>
	</main>
</template>
