import { defineCollection, defineContentConfig, z } from '@nuxt/content';

// One collection per language: content/de/docs/… is /docs/…, content/en/docs/… is /en/docs/… (the locale prefix comes
// from i18n, so the stored path is the same in both).
const docs = (locale: string) =>
	defineCollection({
		type: 'page',
		source: { include: `${locale}/**/*.md`, prefix: '' },
		schema: z.object({ icon: z.string().optional() }),
	});

export default defineContentConfig({
	collections: { docs_de: docs('de'), docs_en: docs('en') },
});
