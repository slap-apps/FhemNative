<script setup lang="ts">
	// Every component of the editor's catalogue by category, each with a live example from the demo to try right here;
	// the rest of the card leads to its page with every setting.
	const { t } = useI18n();
	const localePath = useLocalePath();
	const count = Object.values(componentCategories).flat().length;
	useSeoMeta({ title: () => t('reference.title'), description: () => t('reference.lead', { n: count }) });
	const first = (name: string) => examplesOf(name, 1)[0];
</script>

<template>
	<PageContainer>
		<UPageHeader :title="t('reference.title')" :description="t('reference.lead', { n: count })" class="border-none"/>
		<p class="flex items-center gap-2 text-sm text-muted"><UIcon name="i-lucide-mouse-pointer-click" class="size-4 flex-none"/>{{ t('reference.overviewHint') }}</p>
		<!-- the demo's FHEM for every example below (the connection is shared, not injected) -->
		<ClientOnly>
			<DemoConnection/>
		</ClientOnly>
		<section v-for="(names, category) in componentCategories" :key="category" class="mt-10">
			<h2 class="mb-4 text-sm font-medium text-muted">{{ t(`components.categories.${category}`) }}</h2>
			<UPageGrid>
				<UPageCard
					v-for="name in names" :key="name" :to="localePath(`/components/${componentSlug(name)}`)" variant="subtle"
					:title="t(`${componentTextKey(name)}.NAME`)" :description="t(`${componentTextKey(name)}.INFO`)"
					:ui="{ root: 'min-w-0 rounded-[26px]', container: 'min-w-0 flex-col-reverse justify-end', wrapper: 'min-w-0 w-full', description: 'line-clamp-2' }">
					<!-- usable: above the card's link layer (z-1), so taps in here operate the component instead of opening its page -->
					<div class="relative z-1 flex min-h-40 w-full min-w-0 cursor-auto items-center justify-center overflow-hidden rounded-[18px] bg-default p-4">
						<ClientOnly>
							<ComponentExample v-if="first(name)" :component="first(name)!"/>
						</ClientOnly>
					</div>
				</UPageCard>
			</UPageGrid>
		</section>
	</PageContainer>
</template>
