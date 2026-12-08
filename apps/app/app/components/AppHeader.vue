<script setup lang="ts">
	// The header of every page, as in Smart-Sprinkler: the mark (or back), a status line with the connection, the
	// title; the page's buttons on the right. Sticky, on the page background.
	defineProps<{ title: string, back?: string }>();
	const { status, profile } = useFhem();
	const { t } = useI18n();
	const where = computed(() => profile.value?.IP);
</script>

<template>
	<header class="sticky top-0 z-40 -mx-4 bg-default/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
		<div class="flex h-18 items-center gap-3 pl-1">
			<NuxtLink v-if="back" :to="back" :aria-label="t('settings.back')" class="-ml-1 flex size-11 flex-none items-center justify-center rounded-full bg-elevated">
				<UIcon name="i-lucide-arrow-left" class="size-5"/>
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
