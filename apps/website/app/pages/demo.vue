<script setup lang="ts">
	// The demo: the app's real rooms and components against a fake FHEM in this browser (@org/rooms utils/demo.ts).
	// Nothing leaves the page; reloading starts over. Rendered in the browser only (routeRules in nuxt.config.ts).
	const { t } = useI18n();
	useHead({ title: () => t('demo.title') });

	const client = createDemoClient();
	provideConnection(client);
	client.connect();
	onBeforeUnmount(() => client.disconnect());

	const rooms = demoRooms();
	const currentUID = ref(rooms[0]!.UID);
	const current = computed(() => rooms.find((room) => room.UID === currentUID.value)!);
	provideRoomNavigation((target) => {
		const room = rooms.find((r) => r.UID === target || r.name === target);
		if (room) currentUID.value = room.UID;
	});
</script>

<template>
	<main class="mx-auto flex min-h-dvh max-w-[440px] flex-col px-4">
		<header class="flex h-18 flex-none items-center gap-3 pl-1">
			<NuxtLink to="/" :aria-label="t('demo.home')"><LogoMark class="size-8 flex-none text-primary"/></NuxtLink>
			<div class="min-w-0 flex-1">
				<p class="flex items-center gap-1.5 truncate text-xs text-muted"><i class="size-1.5 flex-none rounded-full bg-primary"/>{{ t('demo.note') }}</p>
				<p class="truncate text-[17px] leading-snug font-medium">{{ current.name }}</p>
			</div>
		</header>
		<nav class="flex gap-2 pb-2" :aria-label="t('demo.rooms')">
			<button
				v-for="room in rooms" :key="room.UID" type="button" class="rounded-full px-4 py-2 text-sm font-medium"
				:class="room.UID === currentUID ? 'bg-inverted text-inverted' : 'bg-elevated text-muted'" :aria-pressed="room.UID === currentUID"
				@click="currentUID = room.UID">
				{{ room.name }}
			</button>
		</nav>
		<!-- the room as the app shows it: percent of this box, from below the header to the screen's bottom -->
		<div class="-mx-4 h-[calc(100dvh-8rem)] min-h-[560px] flex-none overflow-x-hidden overflow-y-auto">
			<RoomCanvas :key="currentUID" :components="current.components"/>
		</div>
	</main>
</template>
