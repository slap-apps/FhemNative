<script setup lang="ts">
	import type { NavigationMenuItem } from '@nuxt/ui';

	const { t, locale } = useI18n();
	const localePath = useLocalePath();
	const route = useRoute();
	const switchLocalePath = useSwitchLocalePath();
	const other = computed(() => (locale.value === 'de' ? 'en' : 'de'));

	const items = computed<NavigationMenuItem[]>(() => [
		{ label: t('nav.docs'), to: localePath('/docs/getting-started'), active: route.path.startsWith(localePath('/docs')) },
		{ label: t('nav.components'), to: localePath('/components'), active: route.path.startsWith(localePath('/components')) },
		{ label: t('nav.demo'), to: localePath('/demo') },
		{ label: t('nav.pricing'), to: `${localePath('/')}#pricing`, active: false },
	]);

	// the docs search: every docs section of this language, loaded once per language
	const collection = useDocsCollection();
	const { data: search } = useLazyAsyncData(() => `search-${locale.value}`, () => queryCollectionSearchSections(collection.value), { server: false });
	const { data: navigation } = await useDocsNavigation();
	// phones and tablets: the menu is a bottom sheet (MobileMenu), not Nuxt UI's slideover
	const menuOpen = ref(false);
</script>

<template>
	<UHeader :to="localePath('/')" :title="'FhemNative'" :toggle="false" :ui="{ root: 'bg-default/80 border-default/60', container: 'max-w-400' }">
		<template #title>
			<span class="flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
				<LogoMark class="size-7 text-primary"/>FhemNative
			</span>
		</template>

		<UNavigationMenu :items="items" variant="link" :ui="{ link: 'text-[15px]' }"/>

		<template #right>
			<UContentSearchButton :collapsed="true" class="rounded-full" :aria-label="t('nav.search')"/>
			<ThemeMenu class="max-lg:hidden"/>
			<!-- locale false: Nuxt UI's links put the current language in front of paths without one, which would turn the German path back into the English one -->
			<UButton :to="switchLocalePath(other)" :locale="false" variant="ghost" color="neutral" class="uppercase max-lg:hidden" :aria-label="t('nav.language')">{{ other }}</UButton>
			<UButton to="https://github.com/slap-apps/FhemNative" target="_blank" variant="ghost" color="neutral" icon="i-mdi-github" aria-label="GitHub" class="max-lg:hidden"/>
			<UButton to="https://app.fhemnative.de" class="max-sm:hidden">{{ t('nav.openApp') }}</UButton>
			<!-- the app's menu button: four dots that turn into an ✕ -->
			<MenuToggle v-model:open="menuOpen" :label="t('nav.menu')" class="ml-1 lg:hidden"/>
		</template>
	</UHeader>

	<MobileMenu v-model:open="menuOpen"/>

	<ClientOnly>
		<LazyUContentSearch :files="search" :navigation="navigation" :fuse="{ resultLimit: 30 }" :color-mode="false" shortcut="meta_k"/>
	</ClientOnly>
</template>
