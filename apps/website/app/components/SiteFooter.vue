<script setup lang="ts">
	// Legal texts live on slap-apps.de (CONTRIBUTING.md, Rules); the cancel page is in the app (§ 312k BGB).
	const { t } = useI18n();
	const localePath = useLocalePath();

	const columns = computed(() => [
		{
			title: t('footer.product'),
			links: [
				{ label: t('nav.openApp'), to: 'https://app.fhemnative.de' },
				{ label: t('nav.demo'), to: localePath('/demo') },
				{ label: t('nav.pricing'), to: `${localePath('/')}#pricing` },
				{ label: 'GitHub', to: 'https://github.com/slap-apps/FhemNative' },
			],
		},
		{
			title: t('nav.docs'),
			links: [
				{ label: t('footer.start'), to: localePath('/docs/getting-started') },
				{ label: t('footer.install'), to: localePath('/docs/fhem-bundle') },
				{ label: t('footer.move'), to: localePath('/docs/move-from-the-old-app') },
				{ label: t('footer.help'), to: localePath('/docs/troubleshooting') },
				{ label: t('nav.components'), to: localePath('/components') },
				{ label: t('footer.developer'), to: localePath('/docs/developer') },
			],
		},
		{
			title: t('footer.legal'),
			links: [
				{ label: t('footer.imprint'), to: 'https://slap-apps.de/impressum' },
				{ label: t('footer.privacy'), to: 'https://slap-apps.de/datenschutz#zusatz-fhemnative' },
				{ label: t('footer.terms'), to: 'https://slap-apps.de/agb-fhemnative' },
				{ label: t('footer.cancel'), to: 'https://app.fhemnative.de/cancel' },
				{ label: t('footer.trademark'), to: localePath('/markennutzung') },
			],
		},
	]);
	const external = (to: string) => to.startsWith('http');
</script>

<template>
	<footer class="mt-24 border-t border-default/60">
		<PageContainer class="py-12 lg:py-16">
			<div class="flex flex-col gap-10 lg:flex-row lg:justify-between">
				<div class="max-w-xs">
					<span class="flex items-center gap-2.5 text-[17px] font-semibold"><LogoMark class="size-7 text-primary"/>FhemNative</span>
					<p class="mt-3 text-sm leading-relaxed text-muted">{{ t('footer.claim') }}</p>
				</div>
				<div class="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-16">
					<div v-for="column in columns" :key="column.title">
						<p class="mb-3 text-sm font-medium">{{ column.title }}</p>
						<ul class="flex flex-col gap-2 text-sm text-muted">
							<li v-for="link in column.links" :key="link.label">
								<NuxtLink :to="link.to" :target="external(link.to) ? '_blank' : undefined" class="transition-colors hover:text-default">{{ link.label }}</NuxtLink>
							</li>
						</ul>
					</div>
				</div>
			</div>
			<USeparator class="my-8"/>
			<p class="text-sm text-muted">© {{ new Date().getFullYear() }} Slap Apps UG (haftungsbeschränkt) · {{ t('footer.license') }}</p>
		</PageContainer>
	</footer>
</template>
