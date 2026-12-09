<script setup lang="ts">
	import type { ContentSurroundLink } from '@nuxt/ui';
	import { definitions } from '@org/rooms/definitions';

	// One component: what it does, live examples from the demo and every setting with its default, by the editor's
	// form sections (texts from @org/rooms' components.<locale>.json).
	const route = useRoute();
	const { t, te } = useI18n();
	const localePath = useLocalePath();

	const name = componentBySlug(String(route.params.name));
	if (!name) throw createError({ statusCode: 404, statusMessage: t('docs.notFound'), fatal: true });
	const settings = definitions[name]!;
	const key = componentTextKey(name);
	const category = Object.entries(componentCategories).find(([, names]) => names.includes(name))?.[0];
	const examples = examplesOf(name);
	const sections = referenceSections(settings);
	// the settings as one list with the dependencies as subway lines (ReferenceGutter); on phones the lines are badges
	const map = referenceMap(sections);
	const startingAt = (row: number) => map.lines.filter((l) => l.start === row);
	const stoppingAt = (row: number) => map.lines.filter((l) => l.stops.includes(row));

	const label = (group: string, k: string) => (cornerKeys.includes(k) ? t('components.form.corner.title') : te(`${key}.INPUTS.${group}.${k}.name`) ? t(`${key}.INPUTS.${group}.${k}.name`) : k);
	const info = (group: string, k: string) => (te(`${key}.INPUTS.${group}.${k}.info`) ? t(`${key}.INPUTS.${group}.${k}.info`) : '');
	/** a line's name: the value, or for a switch its name (on) or "without" it (off) */
	function lineName(line: ReferenceLine): string {
		if (typeof line.value !== 'boolean') return shown(line.value);
		const name = label(line.group, line.key);
		return line.value ? name : t('reference.without', { name });
	}
	function shown(value: unknown): string {
		if (value === '' || value === null || value === undefined) return '–';
		if (typeof value === 'boolean') return t(value ? 'reference.on' : 'reference.off');
		if (Array.isArray(value)) return value.length ? value.join(', ') : '–';
		return String(value);
	}

	const title = computed(() => t(`${key}.NAME`));
	useSeoMeta({ title, description: () => t(`${key}.INFO`) });
	// the neighbours in the catalogue, for previous/next
	const all = Object.values(componentCategories).flat();
	const at = all.indexOf(name);
	// a missing neighbour stays an empty slot, as in the docs
	const surround = computed(() => [all[at - 1], all[at + 1]].map((n) => n
		? { title: t(`${componentTextKey(n)}.NAME`), description: t(`${componentTextKey(n)}.INFO`), path: localePath(`/components/${componentSlug(n)}`) }
		: undefined) as ContentSurroundLink[]);
</script>

<template>
	<PageContainer>
		<UPage>
			<UPageHeader :title="title" :description="t(`${key}.INFO`)" :headline="category && t(`components.categories.${category}`)">
				<template #links>
					<UButton :to="localePath('/demo')" color="neutral" variant="subtle" trailing-icon="i-lucide-arrow-right">{{ t('reference.tryDemo') }}</UButton>
				</template>
			</UPageHeader>

			<UPageBody>
				<section v-if="examples.length">
					<h2 class="mb-4 text-xl font-semibold">{{ t('reference.examples') }}</h2>
					<div class="flex flex-wrap items-start gap-4 rounded-[26px] bg-elevated p-5">
						<ClientOnly>
							<DemoConnection>
								<ComponentExample v-for="example in examples" :key="example.UID" :component="example"/>
							</DemoConnection>
							<template #fallback><div class="h-24"/></template>
						</ClientOnly>
					</div>
					<p class="mt-3 text-sm text-muted">{{ t('reference.examplesHint') }}</p>
				</section>

				<section class="mt-10">
					<div class="overflow-hidden rounded-[22px] bg-elevated">
						<template v-for="(row, n) in map.rows" :key="'section' in row ? row.section : row.entry.group + row.entry.key">
							<div v-if="'section' in row" class="flex border-b border-default/60">
								<ReferenceGutter v-if="map.tracks" :lines="map.lines" :row="n" :tracks="map.tracks" class="ml-3 max-sm:hidden"/>
								<h2 class="px-5 pt-6 pb-3 text-lg font-semibold" :class="map.tracks ? 'sm:pl-3' : ''">{{ t(`components.form.sections.${row.section}`) }}</h2>
							</div>
							<div v-else class="flex border-b border-default/60 last:border-none">
								<ReferenceGutter v-if="map.tracks" :lines="map.lines" :row="n" :tracks="map.tracks" class="ml-3 max-sm:hidden"/>
								<div class="grid min-w-0 flex-1 gap-1 px-5 py-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-6" :class="map.tracks ? 'sm:pl-3' : ''">
									<div>
										<p class="font-medium">{{ label(row.entry.group, row.entry.key) }}</p>
										<code class="text-xs text-muted">{{ row.entry.key }}</code>
									</div>
									<div class="text-sm">
										<p v-if="info(row.entry.group, row.entry.key)" class="text-toned">{{ info(row.entry.group, row.entry.key) }}</p>
										<p class="mt-1 text-muted">
											<template v-if="row.entry.choices">{{ t('reference.choices') }}: <code>{{ row.entry.choices.join(', ') }}</code> · </template>
											{{ t('reference.default') }}: <code>{{ shown(row.entry.fallback) }}</code>
										</p>
										<!-- the lines this setting starts: the map's legend -->
										<p v-if="startingAt(n).length" class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
											{{ t('reference.shows') }}
											<span v-for="line in startingAt(n)" :key="line.id" class="rounded-full px-2 py-0.5 font-medium text-white" :style="{ background: line.color }">{{ lineName(line) }}</span>
										</p>
										<!-- phones: the lines stopping here as badges, instead of the map -->
										<p v-if="stoppingAt(n).length" class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted sm:hidden">
											{{ t('reference.dependsOn') }}
											<span v-for="line in stoppingAt(n)" :key="line.id" class="rounded-full px-2 py-0.5 font-medium text-white" :style="{ background: line.color }">{{ label(line.group, line.key) }}: {{ lineName(line) }}</span>
										</p>
										<p v-if="row.entry.dependsOn" class="mt-1 text-muted max-sm:hidden">
											{{ t('reference.dependsOn') }}
											<span v-for="(d, k) in row.entry.dependsOn" :key="d.key">{{ k ? ', ' : '' }}{{ label(d.group, d.key) }} = {{ shown(d.value) }}</span>
										</p>
									</div>
								</div>
							</div>
						</template>
					</div>
				</section>

				<USeparator class="my-10"/>
				<UContentSurround :surround="surround"/>
			</UPageBody>
		</UPage>
	</PageContainer>
</template>
