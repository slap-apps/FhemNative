<script setup lang="ts">
	// The app's real rooms and components against a fake FHEM in this browser (@org/rooms utils/demo.ts), editor
	// included. Nothing leaves the page; reloading starts over. Fills its parent, which sets the size: the /demo page or
	// the landing page's phone. Browser only (ClientOnly or ssr: false), since the fake FHEM runs here.
	// `page`: laid out like the app's start page, header and rooms within the page's lines, the room the full width.
	const props = defineProps<{ page?: boolean }>();
	const lines = computed(() => (props.page ? resolveComponent('PageContainer') : 'div'));
	const { t } = useI18n();
	const localePath = useLocalePath();
	// popups, pickers and sheets of the rooms size to this box and open inside it, not over the whole page
	const box = useTemplateRef('box');
	provideRoomFrame(box);

	const client = createDemoClient();
	provideConnection(client);
	client.connect();
	onBeforeUnmount(() => client.disconnect());

	const editor = useEditor();
	// rooms laid out for this box: the desktop layout from a wide box on (the /demo page on a computer), each layout
	// with its own edits. Not switched while editing, which would drop the draft.
	const { width } = useElementSize(box);
	const layout = ref<'phone' | 'desktop'>('phone');
	watchEffect(() => {
		if (!editor.editing.value && width.value) layout.value = width.value >= 900 ? 'desktop' : 'phone';
	});
	const layouts = { phone: ref(demoRooms('phone')), desktop: ref(demoRooms('desktop')) };
	const saved = computed({ get: () => layouts[layout.value].value, set: (rooms) => { layouts[layout.value].value = rooms; } });
	provideEditor({ rooms: saved, grid: ref({ enabled: true, gridSize: 20 }), save: (edited) => { saved.value = edited; } });
	const rooms = editor.rooms;
	const currentUID = ref(saved.value[0]!.UID);
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]!);
	onBeforeUnmount(() => editor.cancel());
	provideRoomNavigation((target) => {
		const room = rooms.value.find((r) => r.UID === target || r.name === target);
		if (room) currentUID.value = room.UID;
	});
</script>

<template>
	<!-- contain: layout makes the box the reference of the overlays' fixed positions -->
	<div ref="box" class="relative flex h-full flex-col contain-[layout]">
		<component :is="lines" class="w-full flex-none" :class="page ? '' : 'px-4'">
			<header class="flex h-18 flex-none items-center gap-3 pl-1">
				<NuxtLink :to="localePath('/')" :aria-label="t('demo.home')"><LogoMark class="size-8 flex-none text-primary"/></NuxtLink>
				<div class="min-w-0 flex-1">
					<p class="flex items-center gap-1.5 truncate text-xs text-muted"><i class="size-1.5 flex-none rounded-full bg-primary"/>{{ t('demo.note') }}</p>
					<p class="truncate text-[17px] leading-snug font-medium">{{ current.name }}</p>
				</div>
				<button
					v-if="!editor.editing.value" type="button" :aria-label="t('demo.edit')"
					class="flex size-9 flex-none items-center justify-center rounded-full bg-elevated" @click="editor.start()">
					<UIcon name="i-lucide-pencil" class="size-4"/>
				</button>
			</header>
			<nav class="flex flex-none gap-2 overflow-x-auto pb-2" :aria-label="t('demo.rooms')">
				<button
					v-for="room in rooms" :key="room.UID" type="button" class="flex-none rounded-full px-4 py-2 text-sm font-medium"
					:class="room.UID === currentUID ? 'bg-inverted text-inverted' : 'bg-elevated text-muted'" :aria-pressed="room.UID === currentUID"
					@click="currentUID = room.UID">
					{{ room.name }}
				</button>
			</nav>
		</component>
		<!-- the room as the app shows it: percent of this box. isolate keeps the components' z-indexes in here, under
			 the popups and sheets that open in the box -->
		<div class="isolate min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
			<EditorContextMenu :room="current.UID">
				<RoomCanvas :key="current.UID" :components="current.components" :container="current.UID"/>
			</EditorContextMenu>
		</div>
		<div v-if="editor.editing.value" class="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center px-3.5" :class="editor.barOnTop.value && 'z-60'">
			<EditorToolbar :room="current.UID"/>
		</div>
	</div>
</template>
