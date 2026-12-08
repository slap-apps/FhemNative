<script setup lang="ts">
	// The room on screen. Until the components are ported (MIGRATION.md, phase 4) it lists what the room holds.
	const { rooms, current } = useRooms();
	const { profiles } = useSettings();
	const { fhemBundle } = useRuntimeConfig().public;
	const { t } = useI18n();
	const roomsOpen = ref(false);
</script>

<template>
	<main class="mx-auto max-w-3xl px-4 pb-32">
		<AppHeader :title="current?.name ?? 'FhemNative'">
			<NuxtLink to="/settings" :aria-label="t('settings.open')" class="flex size-11 flex-none items-center justify-center rounded-full bg-elevated">
				<UIcon name="i-lucide-sliders-horizontal" class="size-5"/>
			</NuxtLink>
		</AppHeader>

		<div v-if="!profiles.length && !fhemBundle" class="mt-6 flex flex-col items-start gap-4 rounded-[26px] bg-elevated p-6">
			<p class="text-lg font-medium">{{ t('home.noProfile.title') }}</p>
			<p class="text-sm text-toned">{{ t('home.noProfile.text') }}</p>
			<UButton to="/settings" size="lg">{{ t('home.noProfile.action') }}</UButton>
		</div>

		<div v-else-if="!current" class="mt-6 flex flex-col items-start gap-4 rounded-[26px] bg-elevated p-6">
			<p class="text-lg font-medium">{{ t('home.noRooms.title') }}</p>
			<p class="text-sm text-toned">{{ t('home.noRooms.text') }}</p>
			<UButton to="/settings" size="lg">{{ t('home.noRooms.action') }}</UButton>
		</div>

		<template v-else>
			<div class="flex items-baseline justify-between px-2 pt-4">
				<h2 class="text-[17px] font-medium">{{ t('home.components', current.components.length) }}</h2>
			</div>
			<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
				<div v-for="component in current.components" :key="component.UID" class="flex h-28 flex-col justify-between rounded-[26px] bg-elevated p-4">
					<span class="text-xs text-muted">{{ component.name }}</span>
					<span class="truncate text-[15px] font-medium">{{ component.inputs.headline || component.inputs.device || component.inputs.label || '—' }}</span>
				</div>
			</div>
			<p class="mt-4 px-2 text-xs text-dimmed">{{ t('home.componentsSoon') }}</p>
		</template>

		<!-- the dock floats above a fade into the page, as in Smart-Sprinkler -->
		<template v-if="rooms.length">
			<div class="pointer-events-none fixed inset-x-0 bottom-0 h-28 bg-linear-to-t from-default via-(--ui-bg)/80 to-transparent"/>
			<div class="fixed inset-x-0 bottom-[max(0.875rem,env(safe-area-inset-bottom))] mx-auto max-w-3xl px-3.5">
				<div class="flex items-center gap-3 rounded-full border border-default bg-accented py-1.5 pr-1.5 pl-5">
					<div class="min-w-0 flex-1">
						<b class="block truncate text-sm leading-tight font-medium text-highlighted">{{ current?.name }}</b>
						<span class="block truncate text-[11.5px] text-muted">{{ t('rooms.subtitle', rooms.length) }}</span>
					</div>
					<button type="button" :aria-label="t('rooms.open')" class="flex size-11 flex-none items-center justify-center rounded-full bg-primary text-(--fn-on-primary)" @click="roomsOpen = true">
						<UIcon name="i-lucide-layout-grid" class="size-5"/>
					</button>
				</div>
			</div>
			<RoomsSheet v-model:open="roomsOpen"/>
		</template>
	</main>
</template>
