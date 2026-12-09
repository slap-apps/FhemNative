<script setup lang="ts">
	// The menu on phones and tablets: a bottom sheet like the app's (Sheet.vue's look), with the four destinations as
	// tiles, the theme and language, and the app. Docs opens a second sheet on top with every docs page (they will
	// grow into groups). Closes on navigation.
	const open = defineModel<boolean>('open', { required: true });
	const docsOpen = ref(false);
	const { t, locale } = useI18n();
	const localePath = useLocalePath();
	const route = useRoute();
	watch(() => route.fullPath, () => {
		open.value = false;
		docsOpen.value = false;
	});

	const count = Object.values(componentCategories).flat().length;
	const NuxtLink = resolveComponent('NuxtLink');
	const inDocs = computed(() => route.path.startsWith(localePath('/docs')));
	const tiles = computed(() => [
		{ key: 'docs', icon: 'i-lucide-book-open', to: localePath('/docs/getting-started'), active: inDocs.value },
		{ key: 'components', icon: 'i-lucide-toggle-right', to: localePath('/components'), active: route.path.startsWith(localePath('/components')) },
		{ key: 'demo', icon: 'i-lucide-play', to: localePath('/demo'), active: false },
		{ key: 'pricing', icon: 'i-lucide-heart', to: `${localePath('/')}#pricing`, active: false },
	]);

	const { data: navigation } = await useDocsNavigation();
	const docs = computed(() => localiseTree(navigation.value?.find((item) => item.path === '/docs')?.children, localePath));
	const switchLocalePath = useSwitchLocalePath();
	const other = computed(() => (locale.value === 'de' ? 'en' : 'de'));
</script>

<template>
	<UDrawer
		v-model:open="open" inset :title="t('nav.menu')" :handle="false"
		:ui="{ content: 'inset-x-2.5 mx-auto max-w-lg mb-[max(0.625rem,env(safe-area-inset-bottom))] rounded-[40px] bg-elevated ring-0 p-2 pb-4', overlay: 'bg-(--ui-bg)/80' }">
		<template #content>
			<div class="relative h-7">
				<span class="absolute top-2.5 left-1/2 h-1 w-9.5 -translate-x-1/2 rounded-full bg-accented"/>
			</div>
			<nav class="grid grid-cols-2 gap-2 px-1.5" :aria-label="t('nav.menu')">
				<component
					:is="tile.key === 'docs' ? 'button' : NuxtLink" v-for="tile in tiles" :key="tile.key" v-bind="tile.key === 'docs' ? { type: 'button', onClick: () => (docsOpen = true) } : { to: tile.to }"
					class="flex flex-col gap-2 rounded-[24px] p-4 text-left transition-colors"
					:class="tile.active ? 'bg-primary text-(--fn-on-primary)' : 'bg-accented/60 hover:bg-accented'">
					<span class="flex items-center justify-between">
						<UIcon :name="tile.icon" class="size-5" :class="!tile.active && 'text-primary'"/>
						<UIcon v-if="tile.key === 'docs'" name="i-lucide-chevron-right" class="size-4 opacity-60"/>
					</span>
					<span>
						<b class="block text-[15px] font-medium">{{ t(`nav.${tile.key}`) }}</b>
						<span class="block text-xs" :class="tile.active ? 'opacity-75' : 'text-muted'">{{ t(`nav.hints.${tile.key}`, { n: count }) }}</span>
					</span>
				</component>
			</nav>

			<!-- the docs: a second sheet on top, the whole tree, the page being read highlighted -->
			<UDrawer
				v-model:open="docsOpen" nested inset :title="t('nav.docs')" :handle="false"
				:ui="{ content: 'inset-x-2.5 mx-auto max-w-lg mb-[max(0.625rem,env(safe-area-inset-bottom))] rounded-[40px] bg-elevated ring-0 p-2 pb-4', overlay: 'bg-(--ui-bg)/60' }">
				<template #content>
					<div class="relative px-5 pt-6 pb-2 text-center">
						<span class="absolute top-2.5 left-1/2 h-1 w-9.5 -translate-x-1/2 rounded-full bg-accented"/>
						<UButton icon="i-lucide-arrow-left" color="neutral" variant="soft" class="absolute top-3.5 left-3" :aria-label="t('nav.back')" @click="docsOpen = false"/>
						<h2 class="text-[22px] font-medium tracking-tight">{{ t('nav.docs') }}</h2>
					</div>
					<div class="max-h-[65dvh] overflow-y-auto px-3 pb-1">
						<UContentNavigation :navigation="docs" highlight :ui="{ link: 'py-2.5 text-[15px]' }"/>
					</div>
				</template>
			</UDrawer>

			<!-- the theme and the language in one row -->
			<div class="mt-3 px-1.5">
				<ThemeControls compact>
					<UButton :to="switchLocalePath(other)" :locale="false" color="neutral" variant="soft" class="size-9 justify-center bg-default text-xs font-semibold uppercase" :aria-label="t('nav.language')">{{ other }}</UButton>
				</ThemeControls>
			</div>

			<div class="mt-3 flex gap-2 px-1.5">
				<UButton to="https://app.fhemnative.de" size="lg" block class="flex-1">{{ t('nav.openApp') }}</UButton>
				<UButton to="https://github.com/slap-apps/FhemNative" target="_blank" size="lg" color="neutral" variant="soft" icon="i-mdi-github" aria-label="GitHub"/>
			</div>
		</template>
	</UDrawer>
</template>
