import type { Room } from '@org/fhem';

// The rooms in their stored and exported format; the one on screen is remembered per device. In demo mode both are
// the demo's instead, in memory.
export const useRooms = createSharedComposable(() => {
	const demo = useDemoMode();
	const stored = useLocalStorage<Room[]>('fhemnative.rooms', []);
	const storedUID = useLocalStorage('fhemnative.room', '');
	const sandbox = ref<Room[]>([]);
	const sandboxUID = ref('');
	watch(demo, (on) => {
		// the layout for the screen it starts on; the rooms keep their percent positions when the window changes later
		if (on && !sandbox.value.length) sandbox.value = demoRooms(window.innerWidth >= 900 ? 'desktop' : 'phone');
	}, { immediate: true });

	const rooms = computed<Room[]>({
		get: () => (demo.value ? sandbox.value : stored.value),
		set: (value) => (demo.value ? (sandbox.value = value) : (stored.value = value)),
	});
	// the room on screen is in the URL (`/?room=<UID>`), so the browser's and Android's back and forward go between
	// rooms; the remembered one only opens the app (or `/` without a room) where it was left
	const router = useRouter();
	const remembered = computed<string>({
		get: () => (demo.value ? sandboxUID.value : storedUID.value),
		set: (value) => (demo.value ? (sandboxUID.value = value) : (storedUID.value = value)),
	});
	// only a room of these rooms: not the demo's after leaving it, nor a deleted one (the room view replaces those)
	const inURL = computed(() => {
		const room = router.currentRoute.value.query.room;
		return typeof room === 'string' && rooms.value.some((r) => r.UID === room) ? room : '';
	});
	watch(inURL, (uid) => {
		if (uid) remembered.value = uid;
	}, { immediate: true });
	const currentUID = computed<string>({
		get: () => inURL.value || remembered.value,
		set: (value) => {
			remembered.value = value;
			if (value !== inURL.value) router.push({ path: '/', query: { room: value } });
		},
	});
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]);
	return { rooms, currentUID, current };
});
