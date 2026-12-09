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
	const currentUID = computed<string>({
		get: () => (demo.value ? sandboxUID.value : storedUID.value),
		set: (value) => (demo.value ? (sandboxUID.value = value) : (storedUID.value = value)),
	});
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]);
	return { rooms, currentUID, current };
});
