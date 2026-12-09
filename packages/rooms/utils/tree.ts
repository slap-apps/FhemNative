import type { FhemComponentContainerSettings, FhemComponentSettings, Room } from '@org/fhem';

// Walking the rooms: a "container" is a list of placed components, either a room's (its UID) or one page of a
// container component (its containerUID).

export function findContainer(rooms: Room[], id: string): FhemComponentSettings[] | null {
	for (const room of rooms) {
		if (room.UID === id) return room.components;
		const found = inComponents(room.components, id);
		if (found) return found;
	}
	return null;
}

function inComponents(components: FhemComponentSettings[], id: string): FhemComponentSettings[] | null {
	for (const component of components) {
		for (const page of component.components ?? []) {
			if (page.containerUID === id) return page.components;
			const found = inComponents(page.components, id);
			if (found) return found;
		}
	}
	return null;
}

/** The component and the list it sits in. */
export function findComponent(rooms: Room[], uid: string): { component: FhemComponentSettings, container: FhemComponentSettings[] } | null {
	const walk = (list: FhemComponentSettings[]): ReturnType<typeof findComponent> => {
		for (const component of list) {
			if (component.UID === uid) return { component, container: list };
			for (const page of component.components ?? []) {
				const found = walk(page.components);
				if (found) return found;
			}
		}
		return null;
	};
	for (const room of rooms) {
		const found = walk(room.components);
		if (found) return found;
	}
	return null;
}

export function newUID(): string {
	return crypto.randomUUID();
}

/** A copy with new UIDs throughout, nested pages included (pages are named `<componentUID>_<uid>`). */
export function cloneWithNewUIDs(component: FhemComponentSettings): FhemComponentSettings {
	const copy: FhemComponentSettings = JSON.parse(JSON.stringify(component));
	const renew = (c: FhemComponentSettings) => {
		c.UID = newUID();
		c.components = c.components?.map((page: FhemComponentContainerSettings) => ({
			containerUID: `${c.UID}_${newUID()}`,
			components: page.components.map((child) => (renew(child), child)),
		}));
	};
	renew(copy);
	return copy;
}

/** Percent values of a stored position as numbers (rooms store "12.5%"). */
export function percent(value: string | number): number {
	return typeof value === 'number' ? value : parseFloat(value) || 0;
}

/** The page (canvas) an element is the empty space of: a canvas itself or its grid layer; null for anything else. */
export function emptyPageOf(el: Element | null): string | null {
	const page = el instanceof HTMLElement && el.dataset.grid !== undefined ? el.parentElement : el;
	return page instanceof HTMLElement ? page.dataset.container ?? null : null;
}
