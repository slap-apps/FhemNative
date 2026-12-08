<script setup lang="ts">
	const { locale } = useI18n();
	const palette = usePalette();
	const colorMode = useColorMode();
	const { informedVersion } = useSettings();
	const { version } = useRuntimeConfig().public;

	// the connection runs as long as the app does
	useFhem();
	// a Button Menu in a room switches the room on screen; it names the room as the old app stored it (by name)
	const { rooms, currentUID } = useRooms();
	provideRoomNavigation((target) => {
		const room = rooms.value.find((r) => r.UID === target || r.name === target);
		if (room) currentUID.value = room.UID;
	});

	// the browser and system bars follow the theme: the page background of the world and mode
	const themeColor = ref('#120a06');
	watch([palette, () => colorMode.value], () => requestAnimationFrame(() => {
		themeColor.value = getComputedStyle(document.documentElement).getPropertyValue('--ui-bg').trim() || themeColor.value;
	}), { immediate: true });
	useHead(() => ({ htmlAttrs: { lang: locale.value }, meta: [{ name: 'theme-color', content: themeColor.value }] }));

	// what's new, once per version; not on the very first start
	const releaseOpen = ref(false);
	if (!informedVersion.value) informedVersion.value = version;
	else if (informedVersion.value !== version) {
		releaseOpen.value = true;
		informedVersion.value = version;
	}
</script>

<template>
	<!-- Nuxt UI follows the @nuxtjs/i18n locale by itself (its ui-i18n plugin), so no :locale here -->
	<UApp :toaster="{ position: 'top-center' }">
		<div class="min-h-dvh bg-default text-default">
			<NuxtPage/>
		</div>
		<ReleaseNotesSheet v-model:open="releaseOpen"/>
	</UApp>
</template>
