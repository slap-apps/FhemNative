import type { ComponentPosition, FhemComponentSettings, Room } from '@org/fhem';
import { defaultInputs, definitions } from '../definitions';

// The room editor: selection, undo/redo and the context menu's actions.
// The host hands in its rooms, grid and how to save (provideEditor); editing works on a draft of the rooms, so
// cancelling just drops it, and the host saves once when editing ends (the app: storage + shared config).

export interface EditorHost {
	rooms: Ref<Room[]>;
	grid: Ref<{ enabled: boolean, gridSize: number }>;
	save: (rooms: Room[]) => void | Promise<void>;
}

/** What the editor's sheets show: the component catalogue / settings form, a room's form, a component's details. */
export interface EditorPanels {
	component: null | { mode: 'new', container: string } | { mode: 'edit', uid: string };
	room: null | { mode: 'new' } | { mode: 'edit', uid: string };
	details: null | { uids: string[] };
	/** components from a file or a QR code, into this container */
	import: null | { container: string };
}

const host = shallowRef<EditorHost>();
const editing = ref(false);
const draft = ref<Room[]>([]);
const history = ref<string[]>([]);
const at = ref(0);
const selection = ref<string[]>([]);
const selectionContainer = ref<string | null>(null);
/** where new and pasted components go: the container last tapped (its empty space or a component in it) */
const target = ref<string | null>(null);
const clipboard = shallowRef<FhemComponentSettings[]>([]);
const panels = reactive<EditorPanels>({ component: null, room: null, details: null, import: null });
/** popups and pickers open while editing: the editor's bar goes above them (and only then, not above its own panes) */
const openContainers = ref(0);

export function provideEditor(value: EditorHost) {
	host.value = value;
}

// rooms are plain JSON; structuredClone can't take the reactive proxies inside arrays like the selection
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const round = (value: number, step: number) => Math.round(Math.round(value / step) * step * 1000) / 1000;
const pct = (value: number) => `${value}%`;

export function useEditor() {
	const rooms = computed(() => (editing.value ? draft.value : (host.value?.rooms.value ?? [])));
	/** the grid step in percent of the container: size 20 → 2%, no grid → 0.1% */
	const step = computed(() => (host.value?.grid.value.enabled ? host.value.grid.value.gridSize / 10 : 0.1));
	const container = (id: string | null) => (id ? findContainer(draft.value, id) : null);
	const selected = () => (container(selectionContainer.value) ?? []).filter((c) => selection.value.includes(c.UID));

	// ---- session and history ------------------------------------------------------------------------------------
	function start() {
		if (editing.value || !host.value) return;
		draft.value = clone(host.value.rooms.value);
		history.value = [JSON.stringify(draft.value)];
		at.value = 0;
		target.value = null;
		editing.value = true;
	}
	function stop() {
		editing.value = false;
		clearSelection();
		panels.component = panels.room = panels.details = panels.import = null;
	}
	function cancel() {
		stop();
		draft.value = [];
	}
	async function finish() {
		const result = clone(draft.value);
		const changed = history.value.length > 1 && at.value > 0;
		stop();
		if (changed) await host.value?.save(result);
	}
	/** records the draft as one step to undo; call after every finished change */
	function commit() {
		const snapshot = JSON.stringify(draft.value);
		if (snapshot === history.value[at.value]) return;
		history.value = [...history.value.slice(0, at.value + 1), snapshot];
		at.value = history.value.length - 1;
	}
	/** the rooms in a new order (by UID), dragged in the room list; one undo step */
	function reorderRooms(uids: string[]) {
		const byUID = new Map(draft.value.map((room) => [room.UID, room]));
		draft.value = [...uids.map((uid) => byUID.get(uid)!).filter(Boolean), ...draft.value.filter((room) => !uids.includes(room.UID))];
		commit();
	}
	/** a group's rooms (its groupRooms, by room ID) in a new order; one undo step */
	function reorderGroup(uid: string, ids: number[]) {
		const group = draft.value.find((room) => room.UID === uid);
		if (!group) return;
		const entries = (group.groupRooms ?? []) as { ID?: number }[];
		group.groupRooms = ids.map((id) => entries.find((entry) => entry?.ID === id)).filter(Boolean);
		commit();
	}
	function jump(to: number) {
		if (to < 0 || to >= history.value.length) return;
		at.value = to;
		draft.value = JSON.parse(history.value[to]!);
		// the selection may point at components that are gone now
		selection.value = selection.value.filter((uid) => findComponent(draft.value, uid));
	}

	// ---- selection ----------------------------------------------------------------------------------------------
	/** `additive` (Ctrl/Cmd/Shift): toggle in the current selection, which stays within one container */
	function select(uid: string, inContainer: string, additive = false) {
		if (!additive || selectionContainer.value !== inContainer) {
			selection.value = [uid];
		} else {
			selection.value = selection.value.includes(uid) ? selection.value.filter((u) => u !== uid) : [...selection.value, uid];
		}
		selectionContainer.value = inContainer;
		target.value = inContainer;
	}
	function clearSelection() {
		selection.value = [];
		selectionContainer.value = null;
	}
	function selectAll(inContainer: string) {
		selection.value = (container(inContainer) ?? []).map((c) => c.UID);
		selectionContainer.value = inContainer;
	}

	// ---- placing ------------------------------------------------------------------------------------------------
	function snap(value: number) {
		return round(value, step.value);
	}
	/** writes positions while dragging (no history step; commit() when the gesture ends) */
	function place(uid: string, position: Partial<Record<'top' | 'left' | 'width' | 'height', number>>) {
		const found = findComponent(draft.value, uid);
		if (!found) return;
		for (const [key, value] of Object.entries(position)) (found.component.position as any)[key] = pct(snap(value));
	}

	// ---- edit actions (the context menu) ------------------------------------------------------------------------
	function remove() {
		const list = container(selectionContainer.value);
		if (!list) return;
		for (const c of selected()) list.splice(list.indexOf(c), 1);
		clearSelection();
		commit();
	}
	function copy() {
		clipboard.value = clone(selected());
	}
	/** pastes into the target container, else `into` (the room); shifted by two grid steps */
	function paste(into: string) {
		const to = target.value ?? into;
		const list = container(to);
		if (!list || !clipboard.value.length) return;
		const top = Math.max(0, ...list.map((c) => c.position.zIndex));
		const pasted = clipboard.value.map((c, n) => {
			const copy = cloneWithNewUIDs(c);
			copy.position.top = pct(snap(percent(c.position.top) + step.value * 2));
			copy.position.left = pct(snap(Math.min(100 - percent(c.position.width), percent(c.position.left) + step.value * 2)));
			copy.position.zIndex = top + n + 1;
			return copy;
		});
		list.push(...pasted);
		selection.value = pasted.map((c) => c.UID);
		selectionContainer.value = to;
		clipboard.value = clone(pasted); // pasting again moves on
		commit();
	}
	function duplicate(into: string) {
		copy();
		paste(into);
	}
	/** front: the selection above everything else, back: below; z-indices renumbered 1… in their order */
	function sendTo(where: 'front' | 'back') {
		const list = container(selectionContainer.value);
		if (!list) return;
		const order = [...list].sort((a, b) => a.position.zIndex - b.position.zIndex);
		const chosen = order.filter((c) => selection.value.includes(c.UID));
		const rest = order.filter((c) => !selection.value.includes(c.UID));
		(where === 'front' ? [...rest, ...chosen] : [...chosen, ...rest]).forEach((c, n) => (c.position.zIndex = n + 1));
		commit();
	}
	/** the selection into a new Grouper spanning it; their positions become relative to the group */
	function group() {
		const list = container(selectionContainer.value);
		const chosen = selected();
		if (!list || chosen.length < 2) return;
		const box = (c: FhemComponentSettings) => ({ top: percent(c.position.top), left: percent(c.position.left), width: percent(c.position.width), height: percent(c.position.height) });
		const boxes = chosen.map(box);
		const top = Math.min(...boxes.map((b) => b.top)), left = Math.min(...boxes.map((b) => b.left));
		const width = Math.max(...boxes.map((b) => b.left + b.width)) - left, height = Math.max(...boxes.map((b) => b.top + b.height)) - top;
		const uid = newUID();
		const grouper: FhemComponentSettings = {
			UID: uid,
			name: 'Grouper',
			// exactly the box the children are measured against, not snapped: ungrouping puts them back where they were
			position: { top: pct(round(top, 0.01)), left: pct(round(left, 0.01)), width: pct(round(width, 0.01)), height: pct(round(height, 0.01)), zIndex: Math.max(...chosen.map((c) => c.position.zIndex)) },
			inputs: {},
			components: [{
				containerUID: `${uid}_${newUID()}`,
				components: chosen.map((c, n) => ({
					...c,
					position: {
						top: pct(round(((boxes[n]!.top - top) / height) * 100, 0.01)),
						left: pct(round(((boxes[n]!.left - left) / width) * 100, 0.01)),
						width: pct(round((boxes[n]!.width / width) * 100, 0.01)),
						height: pct(round((boxes[n]!.height / height) * 100, 0.01)),
						zIndex: c.position.zIndex,
					},
				})),
			}],
		};
		for (const c of chosen) list.splice(list.indexOf(c), 1);
		list.push(grouper);
		selection.value = [uid];
		commit();
	}
	/** the selected containers' components back into this container; a Grouper goes, other containers stay empty */
	function ungroup() {
		const list = container(selectionContainer.value);
		if (!list) return;
		const freed: string[] = [];
		for (const parent of selected().filter((c) => c.components?.length)) {
			const p = { top: percent(parent.position.top), left: percent(parent.position.left), width: percent(parent.position.width), height: percent(parent.position.height) };
			for (const page of parent.components!) {
				for (const child of page.components) {
					child.position = {
						top: pct(round(p.top + (percent(child.position.top) / 100) * p.height, 0.01)),
						left: pct(round(p.left + (percent(child.position.left) / 100) * p.width, 0.01)),
						width: pct(round((percent(child.position.width) / 100) * p.width, 0.01)),
						height: pct(round((percent(child.position.height) / 100) * p.height, 0.01)),
						zIndex: parent.position.zIndex,
					};
					list.push(child);
					freed.push(child.UID);
				}
				page.components = [];
			}
			if (parent.name === 'Grouper') list.splice(list.indexOf(parent), 1);
		}
		selection.value = freed;
		commit();
	}

	// ---- components and rooms (used by the sheets) --------------------------------------------------------------
	/** adds a component of a definition at `position` (percent; default: the container's top left, minimum size) */
	function addComponent(name: string, inputs: Record<string, unknown>, into: string, size: { width: number, height: number }, position?: Partial<ComponentPosition>) {
		const list = container(into);
		const settings = definitions[name];
		if (!list || !settings) return null;
		const uid = newUID();
		const pages = settings.type === 'container' ? Number(inputs.containerPages ?? defaultInputs(settings).containerPages ?? 1) || 1 : 0;
		list.push({
			UID: uid,
			name,
			position: { top: '0%', left: '0%', width: pct(snap(size.width)), height: pct(snap(size.height)), zIndex: Math.max(0, ...list.map((c) => c.position.zIndex)) + 1, ...position },
			inputs: compressInputs(name, inputs),
			...(pages && { components: Array.from({ length: pages }, () => ({ containerUID: `${uid}_${newUID()}`, components: [] })) }),
		});
		selection.value = [uid];
		selectionContainer.value = into;
		commit();
		return uid;
	}
	/** new inputs for a component; a container's page count follows containerPages */
	function updateComponent(uid: string, inputs: Record<string, unknown>) {
		const found = findComponent(draft.value, uid);
		if (!found) return;
		const c = found.component;
		c.inputs = compressInputs(c.name, inputs);
		if (c.components) {
			const pages = Number(resolveInputs(c).containerPages ?? 1) || 1;
			while (c.components.length < pages) c.components.push({ containerUID: `${uid}_${newUID()}`, components: [] });
			c.components.length = pages;
		}
		commit();
	}
	function saveRoom(room: Pick<Room, 'name' | 'icon'> & Partial<Room>) {
		const existing = room.UID ? draft.value.find((r) => r.UID === room.UID) : undefined;
		if (existing) Object.assign(existing, room);
		else draft.value.push({ ID: Math.max(-1, ...draft.value.map((r) => r.ID)) + 1, UID: newUID(), components: [], ...room });
		commit();
	}
	function deleteRoom(uid: string) {
		const gone = draft.value.find((r) => r.UID === uid);
		draft.value = draft.value.filter((r) => r !== gone);
		// a deleted room leaves the groups it was in (groups list rooms as {ID, name})
		for (const r of draft.value) if (r.groupRooms) r.groupRooms = r.groupRooms.filter((g: any) => g?.ID !== gone?.ID);
		commit();
	}

	return {
		editing: readonly(editing),
		rooms,
		step,
		start, cancel, finish, commit,
		canUndo: computed(() => at.value > 0),
		canRedo: computed(() => at.value < history.value.length - 1),
		undo: () => jump(at.value - 1),
		redo: () => jump(at.value + 1),
		selection: readonly(selection),
		selectionContainer: readonly(selectionContainer),
		hasClipboard: computed(() => clipboard.value.length > 0),
		target: readonly(target),
		setTarget: (id: string) => (target.value = id),
		select, clearSelection, selectAll,
		snap, place,
		remove, copy, paste, duplicate, sendTo, group, ungroup,
		addComponent, updateComponent, saveRoom, deleteRoom, reorderRooms, reorderGroup,
		panels,
		/** a Popup/Picker calls this with its open state while editing */
		containerOpen: (open: boolean) => (openContainers.value = Math.max(0, openContainers.value + (open ? 1 : -1))),
		barOnTop: computed(() => openContainers.value > 0 && !Object.values(panels).some(Boolean)),
	};
}
