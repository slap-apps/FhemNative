import type { Room } from '@org/fhem';

// The rooms as the old app stored and exported them; the one on screen is remembered per device.
export const useRooms = createSharedComposable(() => {
	const rooms = useLocalStorage<Room[]>('fhemnative.rooms', []);
	const currentUID = useLocalStorage('fhemnative.room', '');
	const current = computed(() => rooms.value.find((room) => room.UID === currentUID.value) ?? rooms.value[0]);
	return { rooms, currentUID, current };
});
