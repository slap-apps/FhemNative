<script setup lang="ts">
	// The landing page: the live demo in a phone, what FhemNative does, FhemNative Plus (remote access and push), the two
	// ways to run it, pricing.
	const { t, tm, rt } = useI18n();
	const localePath = useLocalePath();
	useSeoMeta({ title: 'FhemNative', titleTemplate: '%s', description: () => t('home.lead'), ogTitle: () => t('home.title'), ogDescription: () => t('home.lead') });

	const componentCount = Object.values(componentCategories).flat().length;
	const features = [
		{ key: 'components', icon: 'i-lucide-toggle-right' },
		{ key: 'editor', icon: 'i-lucide-move' },
		{ key: 'local', icon: 'i-lucide-house-wifi' },
		{ key: 'anywhere', icon: 'i-lucide-smartphone' },
		{ key: 'shared', icon: 'i-lucide-share-2' },
		{ key: 'themes', icon: 'i-lucide-palette' },
	];
	const plus = [
		{ key: 'remote', icon: 'i-lucide-globe-lock' },
		{ key: 'e2e', icon: 'i-lucide-shield-check' },
		{ key: 'push', icon: 'i-lucide-bell-ring' },
	];
	const list = (key: string) => (tm(key) as unknown[]).map((item) => rt(item as never));
</script>

<template>
	<div>
		<!-- hero: the text, and the real app in a phone next to it -->
		<PageContainer class="grid items-center gap-14 pt-10 pb-20 lg:grid-cols-[1fr_auto] lg:gap-20 lg:pt-20">
			<div class="max-w-2xl">
				<UBadge variant="subtle" class="rounded-full px-3 py-1">{{ t('home.badge') }}</UBadge>
				<h1 class="mt-6 text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">{{ t('home.title') }}</h1>
				<p class="mt-6 text-lg leading-relaxed text-pretty text-muted">{{ t('home.lead') }}</p>
				<div class="mt-8 flex flex-wrap gap-3">
					<UButton to="https://app.fhemnative.de" size="xl" trailing-icon="i-lucide-arrow-right">{{ t('nav.openApp') }}</UButton>
					<UButton :to="localePath('/docs/fhem-bundle')" size="xl" color="neutral" variant="subtle">{{ t('home.install') }}</UButton>
				</div>
				<p class="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
					<span v-for="point in list('home.points')" :key="point" class="flex items-center gap-1.5"><UIcon name="i-lucide-check" class="size-4 text-primary"/>{{ point }}</span>
				</p>
			</div>

			<div class="mx-auto flex flex-col items-center gap-4">
				<!-- the shape of a phone at every size: the rooms are laid out in percent of its height, so a shorter frame squashes them -->
				<div class="aspect-[1/2] w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-[48px] border-[10px] border-elevated bg-default shadow-2xl shadow-black/40">
					<ClientOnly>
						<DemoRooms/>
						<template #fallback>
							<div class="flex h-full items-center justify-center"><LogoMark class="size-10 animate-pulse text-primary"/></div>
						</template>
					</ClientOnly>
				</div>
				<p class="flex items-center gap-2 text-sm text-muted"><UIcon name="i-lucide-mouse-pointer-click" class="size-4"/>{{ t('home.tryIt') }}</p>
			</div>
		</PageContainer>

		<!-- what it does -->
		<UPageSection :title="t('home.features.title')" :description="t('home.features.lead')" :ui="{ container: 'max-w-400' }">
			<UPageGrid>
				<UPageCard
					v-for="feature in features" :key="feature.key" :icon="feature.icon" variant="subtle"
					:title="t(`home.features.${feature.key}.title`, { n: componentCount })" :description="t(`home.features.${feature.key}.text`)"
					:ui="{ root: 'rounded-[26px]', leadingIcon: 'text-primary' }"/>
			</UPageGrid>
			<div class="flex justify-center">
				<UButton :to="localePath('/components')" color="neutral" variant="subtle" size="lg" trailing-icon="i-lucide-arrow-right">{{ t('home.features.all', { n: componentCount }) }}</UButton>
			</div>
		</UPageSection>

		<!-- FhemNative Plus: the launch story -->
		<UPageSection :title="t('home.plus.title')" :description="t('home.plus.lead')" :ui="{ container: 'max-w-400' }">
			<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
				<UPageCard
					v-for="item in plus" :key="item.key" :icon="item.icon" variant="subtle"
					:to="localePath(item.key === 'push' ? '/docs/push' : '/docs/remote-access')"
					:title="t(`home.plus.${item.key}.title`)" :description="t(`home.plus.${item.key}.text`)"
					:ui="{ root: 'rounded-[26px]', leadingIcon: 'text-primary' }"/>
			</div>
			<div class="flex flex-wrap justify-center gap-3">
				<UButton :to="localePath('/docs/remote-access')" size="lg" trailing-icon="i-lucide-arrow-right">{{ t('home.plus.more') }}</UButton>
				<UButton :to="localePath('/docs/push')" color="neutral" variant="subtle" size="lg">{{ t('home.plus.pushMore') }}</UButton>
			</div>
		</UPageSection>

		<!-- two ways to run it -->
		<UPageSection :title="t('home.ways.title')" :description="t('home.ways.lead')" :ui="{ container: 'max-w-400' }">
			<!-- min-w-0: the long install command scrolls in its box instead of widening the page -->
			<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
				<UPageCard
					v-for="way in ['bundle', 'hosted']" :key="way" variant="subtle" :to="localePath(way === 'bundle' ? '/docs/fhem-bundle' : '/docs/connection')"
					:icon="way === 'bundle' ? 'i-lucide-house' : 'i-lucide-globe'" :title="t(`home.ways.${way}.title`)" :description="t(`home.ways.${way}.text`)"
					:ui="{ root: 'min-w-0 rounded-[26px]', container: 'min-w-0', wrapper: 'min-w-0 w-full', leadingIcon: 'text-primary', footer: 'w-full min-w-0' }">
					<template #footer>
						<code v-if="way === 'bundle'" class="block overflow-x-auto rounded-2xl bg-default px-4 py-3 text-sm whitespace-nowrap text-toned">update all https://fhemnative.de/fhem/controls_fhemnative.txt</code>
						<span v-else class="text-sm font-medium text-primary">{{ t('home.ways.hosted.more') }} →</span>
					</template>
				</UPageCard>
			</div>
		</UPageSection>

		<!-- pricing -->
		<UPageSection id="pricing" :title="t('home.pricing.title')" :description="t('home.pricing.lead')" :ui="{ container: 'max-w-400' }">
			<UPricingPlans class="mx-auto max-w-6xl">
				<UPricingPlan
					:title="t('home.pricing.free.title')" :description="t('home.pricing.free.text')" price="0 €"
					:features="list('home.pricing.free.features')" :button="{ label: t('nav.openApp'), to: 'https://app.fhemnative.de', color: 'neutral', variant: 'subtle' }"
					:ui="{ root: 'rounded-[26px]' }"/>
				<UPricingPlan
					:title="t('home.pricing.plus.title')" :description="t('home.pricing.plus.text')" :price="t('home.pricing.plus.price')"
					:billing-cycle="t('home.pricing.plus.cycle')" :billing-period="t('home.pricing.plus.period')"
					:badge="t('home.pricing.plus.badge')" :features="list('home.pricing.plus.features')" highlight
					:button="{ label: t('home.pricing.plus.cta'), to: 'https://app.fhemnative.de/account' }"
					:terms="t('home.pricing.plus.terms')" :ui="{ root: 'rounded-[26px]' }"/>
				<UPricingPlan
					:title="t('home.pricing.supporter.title')" :description="t('home.pricing.supporter.text')" :price="t('home.pricing.supporter.price')"
					:billing-cycle="t('home.pricing.supporter.cycle')" :billing-period="t('home.pricing.supporter.period')"
					:badge="t('home.pricing.supporter.badge')" :features="list('home.pricing.supporter.features')"
					:button="{ label: t('home.pricing.supporter.cta'), to: 'https://app.fhemnative.de/account', color: 'neutral', variant: 'subtle' }"
					:terms="t('home.pricing.supporter.terms')" :ui="{ root: 'rounded-[26px]' }"/>
			</UPricingPlans>
		</UPageSection>

		<!-- the old app -->
		<PageContainer>
			<UPageCTA
				:title="t('home.move.title')" :description="t('home.move.text')" variant="subtle"
				:links="[{ label: t('home.move.cta'), to: localePath('/docs/move-from-the-old-app'), trailingIcon: 'i-lucide-arrow-right' }, { label: 'GitHub', to: 'https://github.com/slap-apps/FhemNative', icon: 'i-mdi-github', color: 'neutral', variant: 'subtle' }]"
				:ui="{ root: 'rounded-[26px]' }"/>
		</PageContainer>
	</div>
</template>
