<script setup lang="ts">
	// The header of every page: the mark (or back), a status line with the connection, the title; the page's buttons
	// on the right. Sticky; once the page scrolls, a glass spans the viewport behind it while the content keeps to the
	// page's lines (PageLimiterOverflow).
	const props = defineProps<{ title: string, back?: string }>();
	const router = useRouter();
	// back to where this page was opened from: a step back in history (so the browser's forward still works and
	// the room stays as it was), else straight to `back`
	function goBack(event: MouseEvent) {
		const previous = window.history.state?.back;
		if (typeof previous !== 'string' || router.resolve(previous).path !== props.back) return;
		event.preventDefault();
		router.back();
	}
	const { status, profile } = useFhem();
	const { t } = useI18n();
	const demo = useDemoMode();
	const { y: scrollY } = useWindowScroll();
	const where = computed(() => (demo.value ? t('demo.title') : profile.value?.relay ? t('remote.title') : profile.value?.name || profile.value?.IP));
</script>

<template>
	<header class="sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
		<div
			class="pointer-events-none fixed inset-x-0 top-0 h-[calc(4.5rem+env(safe-area-inset-top))] bg-(--ui-bg)/72 shadow-[inset_0_-1px_0_color-mix(in_oklab,var(--ui-primary)_12%,transparent)] backdrop-blur-xl backdrop-saturate-150 transition-opacity duration-300"
			:class="scrollY > 0 ? 'opacity-100' : 'opacity-0'"/>
		<div class="relative flex h-18 items-center gap-3 pl-1">
			<NuxtLink v-if="back" :to="back" @click="goBack" :aria-label="t('settings.back')" class="-ml-1 flex size-9 flex-none items-center justify-center rounded-full bg-elevated">
				<UIcon name="i-lucide-arrow-left" class="size-4"/>
			</NuxtLink>
			<LogoMark v-else class="size-8 flex-none text-primary"/>
			<div class="min-w-0 flex-1">
				<p class="flex items-center gap-1.5 truncate text-xs text-muted">
					<i class="size-1.5 flex-none rounded-full" :class="status === 'connected' ? 'bg-primary' : status === 'idle' ? 'bg-(--ui-border-accented)' : 'bg-warning'"/>
					<span class="truncate">{{ where ? `${where} · ` : '' }}{{ t(`status.${status}`) }}</span>
				</p>
				<p class="truncate text-[17px] leading-snug font-medium">{{ title }}</p>
			</div>
			<slot/>
		</div>
	</header>
</template>
