<script setup lang="ts">
	// A docs page from content/<locale>/docs/: the sidebar tree, the page, its table of contents and the previous/next page.
	const route = useRoute();
	const { t, locale } = useI18n();
	const localePath = useLocalePath();
	const collection = useDocsCollection();
	// the stored path has no locale prefix (content.config.ts)
	const path = computed(() => `/docs/${([] as string[]).concat(route.params.slug ?? []).join('/')}`.replace(/\/$/, ''));

	const { data: navigation } = await useDocsNavigation();
	const { data: page } = await useAsyncData(() => `doc-${locale.value}-${path.value}`, () => queryCollection(collection.value).path(path.value).first());
	if (!page.value) throw createError({ statusCode: 404, statusMessage: t('docs.notFound'), fatal: true });
	const { data: surround } = await useAsyncData(() => `surround-${locale.value}-${path.value}`, () =>
		queryCollectionItemSurroundings(collection.value, path.value, { fields: ['description'] }));

	const tree = computed(() => localiseTree(navigation.value?.find((item) => item.path === '/docs')?.children, localePath));
	const neighbours = computed(() => surround.value?.map((item) => item && { ...item, path: localePath(item.path) }));

	useSeoMeta({ title: () => page.value?.title, description: () => page.value?.description, ogTitle: () => page.value?.title, ogDescription: () => page.value?.description });
</script>

<template>
	<PageContainer>
		<!-- min-w-0: wide tables and code scroll in their boxes instead of widening the column -->
		<UPage v-if="page" :ui="{ center: 'min-w-0' }">
			<template #left>
				<UPageAside>
					<UContentNavigation :navigation="tree" highlight/>
				</UPageAside>
			</template>

			<UPageHeader :title="page.title" :description="page.description"/>
			<UPageBody class="docs-body">
				<ContentRenderer :value="page"/>
				<USeparator class="my-10"/>
				<UContentSurround :surround="neighbours"/>
			</UPageBody>

			<template v-if="page.body?.toc?.links?.length" #right>
				<UContentToc :links="page.body.toc.links" :title="t('docs.toc')" highlight/>
			</template>
		</UPage>
	</PageContainer>
</template>
