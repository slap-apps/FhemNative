<script setup lang="ts">
	const { locale } = useI18n();
	useHead(() => ({ htmlAttrs: { lang: locale.value } }));
</script>

<template>
	<!-- Nuxt UI follows the @nuxtjs/i18n locale by itself (its ui-i18n plugin), so no :locale here -->
	<UApp>
		<div class="min-h-dvh bg-default text-default">
			<NuxtPage />
		</div>
	</UApp>
</template>
