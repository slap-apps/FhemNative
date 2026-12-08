<script setup lang="ts">
	// The room on screen, drawn by @org/rooms; while editing, its draft, with the editor's dock instead of the rooms'.
	const { currentUID } = useRooms();
	const { profiles, allowEditing } = useSettings();
	const editor = useEditor();
	const rooms = editor.rooms;
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]);
	const { fhemBundle } = useRuntimeConfig().public;
	const { t } = useI18n();
	const roomsOpen = ref(false);
</script>

<template>
	<main class="px-4">
		<AppHeader :title="current?.name ?? 'FhemNative'">
			<button
				v-if="allowEditing && current && !editor.editing.value" type="button" :aria-label="t('home.edit')"
				class="flex size-11 flex-none items-center justify-center rounded-full bg-elevated" @click="editor.start()">
				<UIcon name="i-lucide-pencil-ruler" class="size-5"/>
			</button>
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

		<!-- the room as the old app laid it out: percent of this box, the full width, from below the header to above
			 the dock; what lies further down scrolls -->
		<div v-else class="-mx-4 h-[calc(100dvh-4.5rem-env(safe-area-inset-top)-5.5rem)] overflow-x-hidden overflow-y-auto">
			<EditorContextMenu :room="current.UID">
				<RoomCanvas :key="current.UID" :components="current.components" :container="current.UID"/>
			</EditorContextMenu>
		</div>

		<!-- the dock floats above a fade into the page, as in Smart-Sprinkler -->
		<template v-if="rooms.length">
			<div class="pointer-events-none fixed inset-x-0 bottom-0 h-28 bg-linear-to-t from-default via-(--ui-bg)/80 to-transparent"/>
			<div class="fixed inset-x-0 bottom-[max(0.875rem,env(safe-area-inset-bottom))] mx-auto max-w-3xl px-3.5">
				<EditorToolbar v-if="editor.editing.value && current" :room="current.UID">
					<UButton icon="i-lucide-layout-grid" color="neutral" variant="soft" size="lg" :aria-label="t('rooms.open')" @click="roomsOpen = true"/>
				</EditorToolbar>
				<div v-else class="flex items-center gap-3 rounded-full border border-default bg-accented py-1.5 pr-1.5 pl-5">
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
