<script setup lang="ts">
	const { locale } = useI18n();
	useHead(() => ({ htmlAttrs: { lang: locale.value } }));
</script>

<template>
	<!-- Nuxt UI follows the @nuxtjs/i18n locale by itself (its ui-i18n plugin), so no :locale here -->
	<UApp>
		<NuxtLayout>
			<NuxtPage/>
		</NuxtLayout>
	</UApp>
</template>
