import type { Ref } from 'vue';

// Android's back button closes the open sheet, pane or popup instead of leaving the room: one CloseWatcher per open
// layer, the newest closes first, and history stays as it is (the room URL's back and forward are untouched).
// shortcut: CloseWatcher is Chromium only (Chrome, Edge, Samsung Internet); Firefox on Android still goes back in
// history with a sheet open. Push a history entry per open layer if that ever matters.
interface Watcher { onclose: (() => void) | null; destroy(): void }
declare const CloseWatcher: { new (): Watcher } | undefined;

export function useCloseOnBack(open: Ref<boolean>) {
	if (import.meta.server || typeof CloseWatcher === 'undefined') return;
	let watcher: Watcher | undefined;
	const drop = () => {
		watcher?.destroy();
		watcher = undefined;
	};
	watch(open, (now) => {
		drop();
		if (!now) return;
		watcher = new CloseWatcher!();
		watcher.onclose = () => {
			watcher = undefined;
			open.value = false;
		};
	}, { immediate: true });
	onScopeDispose(drop);
}
