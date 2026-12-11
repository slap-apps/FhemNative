<script setup lang="ts">
	// The room on screen, drawn by @org/rooms; while editing, its draft, with the editor's dock instead of the rooms'.
	const { currentUID } = useRooms();
	const { profiles, allowEditing, navigation } = useSettings();
	const demo = useDemoMode();
	const editor = useEditor();
	const rooms = editor.rooms;
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]);
	const { fhemBundle } = useRuntimeConfig().public;
	const { t } = useI18n();
	const roomsOpen = ref(false);
	// the URL names the room on screen: `/` alone shows the remembered room, a room that isn't there (the demo's after
	// leaving it, a deleted one) the first; either is written into the URL, so going back to this entry shows it again.
	// Without any room, the URL names none.
	const route = useRoute();
	watch([current, () => route.query.room], ([room, inURL]) => {
		if (inURL === room?.UID) return;
		const { room: _, ...query } = route.query;
		navigateTo({ query: room ? { ...query, room: room.UID } : query }, { replace: true });
	}, { immediate: true });
	// the room's box (what its percentages refer to) ends above the dock; with the side menu it keeps the full height,
	// also while editing (a box that shrinks would move every component), and the editor's bar floats over it. The
	// scrolling runs on beneath the bar.
	const withBar = computed(() => navigation.value === 'dock');

	// the first room: straight into the editor's room sheet; dismissed without a room, editing ends again
	function createRoom() {
		editor.start();
		editor.panels.room = { mode: 'new' };
	}
	watch(() => editor.panels.room, (panel) => {
		if (!panel && editor.editing.value && !rooms.value.length) editor.cancel();
	});
</script>

<template>
	<main class="flex h-dvh flex-col">
		<!-- header and notes keep to the page's lines; the room below takes the full width and the rest of the height -->
		<PageLimiterOverflow class="w-full flex-none">
			<AppHeader :title="current?.name ?? 'FhemNative'">
				<!-- editing stays in the header with either navigation; the side menu holds the rooms and the settings -->
				<button
					v-if="allowEditing && current && !editor.editing.value" type="button" :aria-label="t('home.edit')"
					class="flex size-9 flex-none items-center justify-center rounded-full bg-elevated" @click="roomsOpen = false; editor.start()">
					<UIcon name="i-lucide-pencil" class="size-4"/>
				</button>
				<template v-if="navigation === 'dock' || !rooms.length">
					<NuxtLink to="/settings" :aria-label="t('settings.open')" class="flex size-9 flex-none items-center justify-center rounded-full bg-elevated">
						<UIcon name="i-lucide-settings-2" class="size-4"/>
					</NuxtLink>
				</template>
				<MenuToggle v-else v-model:open="roomsOpen" :label="t('rooms.open')"/>
			</AppHeader>
			<DemoBanner/>
			<InstallHint class="mt-4"/>

			<div v-if="!profiles.length && !fhemBundle && !demo" class="mt-6 flex flex-col items-start gap-4 rounded-[26px] bg-elevated p-6">
				<p class="text-lg font-medium">{{ t('home.noProfile.title') }}</p>
				<p class="text-sm text-toned">{{ t('home.noProfile.text') }}</p>
				<div class="flex flex-wrap gap-2">
					<UButton to="/settings" size="lg">{{ t('home.noProfile.action') }}</UButton>
					<UButton color="neutral" variant="soft" size="lg" @click="demo = true">{{ t('home.noProfile.demo') }}</UButton>
				</div>
			</div>

			<!-- no rooms yet: create the first one in the editor, or bring them in from settings -->
			<div v-else-if="!current" class="mt-6 flex flex-col items-start gap-4 rounded-[26px] bg-elevated p-6">
				<p class="text-lg font-medium">{{ t('home.noRooms.title') }}</p>
				<p class="text-sm text-toned">{{ t('home.noRooms.text') }}</p>
				<div class="flex flex-wrap gap-2">
					<UButton v-if="allowEditing" size="lg" icon="i-lucide-house-plus" @click="createRoom">{{ t('home.noRooms.create') }}</UButton>
					<UButton to="/settings" color="neutral" variant="soft" size="lg">{{ t('home.noRooms.action') }}</UButton>
				</div>
				<EditorRoomSheet/>
			</div>
		</PageLimiterOverflow>

		<!-- the room: components are placed in percent of this box, the full width, from below the header to above
			 the dock; what lies further down scrolls -->
		<div
			v-if="current && (profiles.length || fhemBundle || demo)"
			class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
			<div :class="withBar ? 'h-[calc(100%-5.5rem)]' : 'h-full'">
				<EditorContextMenu :room="current.UID">
					<RoomCanvas :key="current.UID" :components="current.components" :container="current.UID"/>
				</EditorContextMenu>
			</div>
		</div>

		<!-- the dock: just the bar, floating with a shadow; while editing the editor's bar takes its place -->
		<template v-if="rooms.length">
			<div class="pointer-events-none fixed inset-x-0 bottom-[max(0.875rem,env(safe-area-inset-bottom))] flex justify-center px-3.5" :class="editor.barOnTop.value && 'z-60'">
				<EditorToolbar v-if="editor.editing.value && current" v-slot="{ size }" :room="current.UID">
					<UButton icon="i-lucide-layout-grid" color="neutral" variant="soft" :size="size" :aria-label="t('rooms.open')" @click="roomsOpen = true"/>
				</EditorToolbar>
				<div
					v-else-if="navigation === 'dock'"
					class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-full border border-default bg-accented py-1.5 pr-1.5 pl-5 shadow-[0_10px_30px_-8px_rgb(0_0_0/0.45)]">
					<div class="min-w-0 flex-1">
						<b class="block truncate text-sm leading-tight font-medium text-highlighted">{{ current?.name }}</b>
						<span class="block truncate text-[11.5px] text-muted">{{ t('rooms.subtitle', rooms.length) }}</span>
					</div>
					<button type="button" :aria-label="t('rooms.open')" class="flex size-11 flex-none items-center justify-center rounded-full bg-primary text-(--fn-on-primary)" @click="roomsOpen = true">
						<UIcon name="i-lucide-layout-grid" class="size-5"/>
					</button>
				</div>
			</div>
			<RoomsSheet v-if="navigation === 'dock'" v-model:open="roomsOpen"/>
			<RoomsMenu v-else v-model:open="roomsOpen"/>
		</template>
	</main>
</template>
