// Switching rooms from inside a room (Button Menu): the host decides what that means (the app: its current room; the
// website's demo: the demo's room), like the FHEM client in useConnection.
// The target is what Button Menu stores: the room's name (old rooms), or its UID.
const go = shallowRef<(room: string) => void>(() => undefined);

export function provideRoomNavigation(navigate: (room: string) => void) {
	go.value = navigate;
}

export function useRoomNavigation() {
	return (room: string) => go.value(room);
}
