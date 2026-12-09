// The docs of the current language (content.config.ts): one collection per locale.
export function useDocsCollection() {
	const { locale } = useI18n();
	return computed(() => `docs_${locale.value as 'de' | 'en'}` as const);
}

/** the docs' sidebar tree, shared by the header (search, mobile menu) and the docs pages */
export function useDocsNavigation() {
	const { locale } = useI18n();
	const collection = useDocsCollection();
	return useAsyncData(() => `nav-${locale.value}`, () => queryCollectionNavigation(collection.value));
}

type Tree = Awaited<ReturnType<typeof queryCollectionNavigation>>;
/** the docs tree with the locale prefix on every link (stored paths have none) */
export function localiseTree(items: Tree | undefined, localePath: (path: string) => string): Tree {
	return (items ?? []).map((item) => ({ ...item, path: localePath(item.path), children: item.children && localiseTree(item.children, localePath) }));
}
