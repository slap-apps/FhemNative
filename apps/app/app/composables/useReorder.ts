/**
 * Reorders a list by dragging a row's handle (mouse, touch or pen): a copy of the row floats under the pointer while its
 * place in the list shows as a drop spot and the other rows slide aside (a TransitionGroup around the list); near the
 * window's edge the page scrolls. The arrow keys on the handle move the row too. Rows carry `data-sortable`, their
 * handle `data-sortable-handle`. The list is reordered in place while dragging; `moved` hears the row's new index once
 * it lands somewhere else, to store the order.
 */
export function useReorder() {
	const active = shallowRef<{ list: unknown[], index: number } | null>(null);
	const moveTo = (list: unknown[], from: number, to: number) => list.splice(to, 0, list.splice(from, 1)[0]);
	const rowsIn = (container: Element) => [...container.children].filter((el): el is HTMLElement => el instanceof HTMLElement && 'sortable' in el.dataset);

	// the floating copy: fixed above everything, so no container (sheet, side menu) clips it
	function lift(row: HTMLElement, box: DOMRect) {
		const ghost = row.cloneNode(true) as HTMLElement;
		ghost.removeAttribute('data-sortable');
		ghost.setAttribute('aria-hidden', 'true');
		Object.assign(ghost.style, {
			position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: '0',
			zIndex: '90', pointerEvents: 'none', borderRadius: '18px', background: 'var(--ui-bg-accented)',
			boxShadow: '0 16px 40px rgb(0 0 0 / 0.35)', transform: 'rotate(1.5deg)', transition: 'none',
		});
		document.body.append(ghost);
		return ghost;
	}

	function start(event: PointerEvent, list: unknown[], index: number, moved?: (to: number) => void) {
		if (event.button !== 0) return;
		const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-sortable]'), container = row?.parentElement;
		if (!row || !container) return;
		event.preventDefault();
		const box = row.getBoundingClientRect(), startX = event.clientX, startY = event.clientY;
		let at = index, ghost: HTMLElement | null = null, waiting = false;
		const move = (pointer: PointerEvent) => {
			if (!ghost) {
				if (Math.hypot(pointer.clientX - startX, pointer.clientY - startY) < 6) return;
				ghost = lift(row, box);
				active.value = { list, index: at };
				document.body.style.userSelect = 'none';
			}
			pointer.preventDefault();
			ghost.style.transform = `translate(${pointer.clientX - startX}px, ${pointer.clientY - startY}px) rotate(1.5deg)`;
			if (pointer.clientY > innerHeight - 80) scrollBy(0, 16);
			else if (pointer.clientY < 80) scrollBy(0, -16);
			// one step per render, so the rows measured are in the order on screen
			if (waiting) return;
			// the first other row whose middle is below the pointer: the row goes in front of it. Layout positions, not the
			// sliding ones, so rows moving aside don't make the spot jump back and forth
			const others = rowsIn(container).filter((_, i) => i !== at);
			const found = others.findIndex((other) => pointer.clientY < (other.offsetParent?.getBoundingClientRect().top ?? 0) + other.offsetTop + other.offsetHeight / 2);
			const to = found === -1 ? others.length : found;
			if (to === at) return;
			moveTo(list, at, to);
			at = to;
			active.value = { list, index: at };
			waiting = true;
			nextTick(() => { waiting = false; });
		};
		const end = () => {
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
			ghost?.remove();
			document.body.style.userSelect = '';
			active.value = null;
			if (at !== index) moved?.(at);
		};
		window.addEventListener('pointermove', move, { passive: false });
		window.addEventListener('pointerup', end);
		window.addEventListener('pointercancel', end);
	}

	function key(event: KeyboardEvent, list: unknown[], index: number, moved?: (to: number) => void) {
		const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : -1;
		if (to < 0 || to >= list.length) return;
		event.preventDefault();
		const container = (event.currentTarget as HTMLElement).closest('[data-sortable]')?.parentElement;
		moveTo(list, index, to);
		moved?.(to);
		// moving the row's element drops the focus; put it back on the same handle
		nextTick(() => container && rowsIn(container)[to]?.querySelector<HTMLElement>('[data-sortable-handle]')?.focus());
	}

	const isActive = (list: unknown[], index: number) => active.value?.list === list && active.value.index === index;
	const dragging = computed(() => !!active.value);
	return { start, key, isActive, dragging };
}
