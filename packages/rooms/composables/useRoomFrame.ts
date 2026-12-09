import type { InjectionKey, Ref } from 'vue';

// Where rooms are shown. The app shows them full screen: popups, pickers and sheets size to the window and open over
// the page. A host that shows them in a smaller box (the website's phone and demo column) provides that box: they
// size to it and open inside it. The box needs `contain: layout`, so the overlays' fixed positions are its own.
const key = Symbol('room frame') as InjectionKey<Ref<HTMLElement | null | undefined>>;

export function provideRoomFrame(box: Ref<HTMLElement | null | undefined>) {
	provide(key, box);
}

export function useRoomFrame() {
	const box = inject(key, undefined);
	const screen = useWindowSize();
	const frame = useElementSize(box, undefined, { box: 'border-box' });
	const framed = computed(() => !!box?.value);
	return {
		/** where overlays open: the box, or the page (Nuxt UI's portal) */
		portal: computed(() => box?.value ?? true),
		width: computed(() => (framed.value ? frame.width.value : screen.width.value)),
		height: computed(() => (framed.value ? frame.height.value : screen.height.value)),
	};
}
