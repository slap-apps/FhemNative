<script setup lang="ts">
	import { createExport, exportFileName, parseExport, type Room } from '@org/fhem';

	const settings = useSettings();
	const { profiles, allowEditing, allowToasts, grid, sharedConfig, navigation } = settings;
	const { rooms } = useRooms();
	const { profile: active, status } = useFhem();
	const palette = usePalette();
	const colorMode = useColorMode();
	const { locale, setLocale, t } = useI18n();
	const { version } = useRuntimeConfig().public;
	const toast = useToast();
	const demo = useDemoMode();
	// accounts only when this build has a Supabase project
	const accounts = !!useSupabase();
	const { user } = useAccount();
	const supporter = useEntitlement('supporter');
	function startDemo() {
		demo.value = true;
		navigateTo('/');
	}

	// profiles
	const profileOpen = ref(false);
	const profileIndex = ref<number | null>(null);
	function editProfile(index: number | null) {
		profileIndex.value = index;
		profileOpen.value = true;
	}
	const isActive = (index: number) => status.value === 'connected' && active.value === profiles.value[index];

	// rooms as a file: existing export files must keep importing (@org/fhem export.ts)
	function exportRooms() {
		const blob = new Blob([JSON.stringify(createExport('Rooms', version, rooms.value))], { type: 'application/json' });
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: exportFileName('Rooms') });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}
	const fileInput = useTemplateRef<HTMLInputElement>('file');
	const pending = ref<Room[] | null>(null);
	async function importRooms(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (fileInput.value) fileInput.value.value = '';
		if (!file) return;
		const result = parseExport(await file.text(), 'Rooms');
		if (typeof result === 'string') return toast.add({ title: t(result === 'invalid' ? 'import.invalid' : 'import.wrongType'), color: 'error' });
		pending.value = result.data;
	}
	function confirmImport() {
		rooms.value = pending.value ?? [];
		pending.value = null;
		toast.add({ title: t('import.done'), color: 'success' });
	}

	const releaseOpen = ref(false);
	const gridSizes = [5, 10, 20, 30];
</script>

<template>
	<main class="pb-16">
		<PageLimiterOverflow>
			<AppHeader :title="t('settings.title')" back="/"/>
			<DemoBanner/>
			<h1 class="mt-4 px-1 text-[34px] leading-tight font-medium tracking-tight">{{ t('settings.title') }}</h1>

			<!-- connection -->
			<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('settings.connection') }}</h2>
			<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
				<SettingsRow v-for="(p, i) in profiles" :key="i" :title="p.IP" :hint="`${p.WSS ? 'wss' : 'ws'} · ${p.PORT || '–'}${isActive(i) ? ` · ${t('settings.active')}` : ''}`" @click="editProfile(i)">
					<span class="flex-none rounded-[14px] bg-accented px-3 py-1.5 text-[13.5px]">{{ p.type === 'fhemweb' ? 'FHEMWEB' : 'Websocket' }}</span>
				</SettingsRow>
				<button type="button" class="flex w-full items-center gap-2 py-3.5 pl-5 text-[15px] font-medium text-primary not-first:border-t not-first:border-default" @click="editProfile(null)">
					<UIcon name="i-lucide-plus" class="size-4"/>{{ t('settings.addProfile') }}
				</button>
			</div>

			<!-- display -->
			<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('settings.display') }}</h2>
			<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
				<SettingsRow :title="t('settings.mode')" :hint="colorMode.value === 'light' ? t('settings.light') : t('settings.dark')">
					<PillToggle v-model="colorMode.preference" :options="[{ value: 'dark', label: t('settings.dark') }, { value: 'light', label: t('settings.light') }]"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.palette')" :hint="t(`palettes.${palette}`)">
					<span class="flex flex-none gap-2.5">
						<button
							v-for="p in palettes" :key="p" type="button" :data-palette="p" :aria-label="t(`palettes.${p}`)" :aria-pressed="p === palette"
							class="size-7 rounded-full bg-(--fn-acc-d)" :class="p === palette && 'ring-2 ring-offset-2 ring-(--ui-text-highlighted) ring-offset-(--ui-bg-elevated)'"
							@click="palette = p"/>
					</span>
				</SettingsRow>
				<SettingsRow :title="t('settings.language')" :hint="locale === 'de' ? 'Deutsch' : 'English'">
					<PillToggle :model-value="locale" :options="[{ value: 'de', label: 'DE' }, { value: 'en', label: 'EN' }]" @update:model-value="setLocale($event as 'de' | 'en')"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.navigation')" :hint="t(`settings.navigation_${navigation}`)">
					<PillToggle v-model="navigation" :options="[{ value: 'dock', label: t('settings.dock') }, { value: 'menu', label: t('settings.menu') }]"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.toasts')" :hint="t('settings.toastsHint')">
					<USwitch v-model="allowToasts" :aria-label="t('settings.toasts')"/>
				</SettingsRow>
			</div>

			<!-- rooms -->
			<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('settings.rooms') }}</h2>
			<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
				<SettingsRow :title="t('settings.allowEditing')" :hint="t('settings.allowEditingHint')">
					<USwitch v-model="allowEditing" :aria-label="t('settings.allowEditing')"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.grid')" :hint="t('settings.gridHint')">
					<USwitch v-model="grid.enabled" :aria-label="t('settings.grid')"/>
				</SettingsRow>
				<SettingsRow v-if="grid.enabled" :title="t('settings.gridSize')" hint="px">
					<PillToggle v-model="grid.gridSize" :options="gridSizes.map((n) => ({ value: n, label: String(n) }))"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.sharedConfig')" :hint="t('settings.sharedConfigHint')">
					<USwitch v-model="sharedConfig.enabled" :aria-label="t('settings.sharedConfig')"/>
				</SettingsRow>
				<div v-if="sharedConfig.enabled" class="grid grid-cols-2 gap-3 border-t border-default px-5 py-3">
					<UFormField :label="t('settings.device')"><UInput v-model.lazy.trim="sharedConfig.device" autocapitalize="off" spellcheck="false" class="w-full"/></UFormField>
					<UFormField :label="t('settings.reading')"><UInput v-model.lazy.trim="sharedConfig.reading" autocapitalize="off" spellcheck="false" class="w-full"/></UFormField>
				</div>
				<SettingsRow :title="t('settings.export')" :hint="t('settings.exportHint')" @click="exportRooms">
					<UIcon name="i-lucide-download" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<SettingsRow :title="t('settings.import')" :hint="t('settings.importHint')" @click="fileInput?.click()">
					<UIcon name="i-lucide-upload" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<input ref="file" type="file" accept="application/json,.json" class="hidden" @change="importRooms">
			</div>

			<!-- app -->
			<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('settings.app') }}</h2>
			<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
				<SettingsRow v-if="accounts" :title="t('account.title')" :hint="user?.email ?? t('account.signedOut')" @click="navigateTo('/account')">
					<span v-if="supporter" class="flex-none rounded-[14px] bg-primary px-3 py-1.5 text-[13.5px] text-(--fn-on-primary)">{{ t('account.supporter') }}</span>
					<UIcon v-else name="i-lucide-chevron-right" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<!-- § 312k BGB: always there, signed in or not -->
				<SettingsRow v-if="accounts" :title="t('cancel.link')" @click="navigateTo('/cancel')">
					<UIcon name="i-lucide-chevron-right" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<SettingsRow v-if="!demo" :title="t('settings.demo')" :hint="t('settings.demoHint')" @click="startDemo">
				<UIcon name="i-lucide-flask-conical" class="size-5 flex-none text-muted"/>
			</SettingsRow>
			<SettingsRow :title="t('settings.releaseNotes')" :hint="t('settings.releaseNotesHint')" @click="releaseOpen = true">
					<span class="flex-none rounded-[14px] bg-accented px-3 py-1.5 text-[13.5px]">{{ version }}</span>
				</SettingsRow>
			</div>

			<ProfileSheet v-model:open="profileOpen" :index="profileIndex"/>
			<ReleaseNotesSheet v-model:open="releaseOpen"/>
			<Sheet :open="!!pending" :title="t('import.confirm', pending?.length ?? 0)" :subtitle="t('import.confirmText')" @update:open="!$event && (pending = null)">
				<template #actions>
					<UButton color="neutral" variant="soft" size="lg" @click="pending = null">{{ t('import.cancel') }}</UButton>
					<UButton size="lg" @click="confirmImport">{{ t('import.replace') }}</UButton>
				</template>
			</Sheet>
		</PageLimiterOverflow>
	</main>
</template>
