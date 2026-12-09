// The editor's actions as menu items (toolbar menus and the right-click menu share them) and their shortcuts.
// `room` is the shown room's UID: where new components go when no container was tapped.
export function useEditorActions(room: MaybeRefOrGetter<string>) {
	const editor = useEditor();
	const { t } = useI18n();
	const into = () => editor.target.value ?? toValue(room);
	const count = computed(() => editor.selection.value.length);
	const selected = () => {
		const list = findContainer(editor.rooms.value, editor.selectionContainer.value ?? '') ?? [];
		return list.filter((c) => editor.selection.value.includes(c.UID));
	};

	const add = () => (editor.panels.component = { mode: 'new', container: into() });
	const settings = () => count.value === 1 && (editor.panels.component = { mode: 'edit', uid: editor.selection.value[0]! });
	const details = () => count.value && (editor.panels.details = { uids: [...editor.selection.value] });
	const importHere = () => (editor.panels.import = { container: into() });
	const paste = () => editor.paste(toValue(room));
	const duplicate = () => editor.duplicate(toValue(room));
	const selectAll = () => editor.selectAll(editor.selectionContainer.value ?? into());
	/** arrow keys: the selection by one grid step */
	function nudge(dx: number, dy: number) {
		for (const c of selected()) {
			const left = percent(c.position.left), top = percent(c.position.top), width = percent(c.position.width);
			editor.place(c.UID, { left: Math.min(100 - width, Math.max(0, left + dx * editor.step.value)), top: Math.max(0, top + dy * editor.step.value) });
		}
		editor.commit();
	}

	const selection = computed(() => [
		[
			{ label: t('editor.settings'), icon: 'i-lucide-sliders-horizontal', disabled: count.value !== 1, onSelect: settings },
			{ label: t('editor.details'), icon: 'i-lucide-qr-code', disabled: !count.value, onSelect: details },
		],
		[
			{ label: t('editor.copy'), icon: 'i-lucide-copy', kbds: ['meta', 'c'], disabled: !count.value, onSelect: editor.copy },
			{ label: t('editor.paste'), icon: 'i-lucide-clipboard-paste', kbds: ['meta', 'v'], disabled: !editor.hasClipboard.value, onSelect: paste },
			{ label: t('editor.duplicate'), icon: 'i-lucide-copy-plus', kbds: ['meta', 'd'], disabled: !count.value, onSelect: duplicate },
			{ label: t('editor.delete'), icon: 'i-lucide-trash-2', kbds: ['delete'], color: 'error' as const, disabled: !count.value, onSelect: editor.remove },
		],
		[
			{ label: t('editor.front'), icon: 'i-lucide-bring-to-front', disabled: !count.value, onSelect: () => editor.sendTo('front') },
			{ label: t('editor.back'), icon: 'i-lucide-send-to-back', disabled: !count.value, onSelect: () => editor.sendTo('back') },
			{ label: t('editor.group'), icon: 'i-lucide-group', kbds: ['meta', 'g'], disabled: count.value < 2, onSelect: editor.group },
			{ label: t('editor.ungroup'), icon: 'i-lucide-ungroup', kbds: ['meta', 'shift', 'g'], disabled: !selected().some((c) => c.components?.length), onSelect: editor.ungroup },
		],
	]);
	const general = computed(() => [
		[
			{ label: t('editor.add'), icon: 'i-lucide-plus', onSelect: add },
			{ label: t('editor.paste'), icon: 'i-lucide-clipboard-paste', kbds: ['meta', 'v'], disabled: !editor.hasClipboard.value, onSelect: paste },
			{ label: t('editor.import'), icon: 'i-lucide-file-down', onSelect: importHere },
			{ label: t('editor.selectAll'), icon: 'i-lucide-box-select', kbds: ['meta', 'a'], onSelect: selectAll },
		],
		[
			{ label: t('editor.editRoom'), icon: 'i-lucide-pencil', onSelect: () => (editor.panels.room = { mode: 'edit', uid: toValue(room) }) },
			{ label: t('editor.newRoom'), icon: 'i-lucide-house-plus', onSelect: () => (editor.panels.room = { mode: 'new' }) },
		],
	]);

	/** registers the keyboard shortcuts while editing and no sheet is open */
	function shortcuts() {
		const idle = () => editor.editing.value && !Object.values(editor.panels).some(Boolean);
		const when = (fn: () => unknown) => () => idle() && fn();
		defineShortcuts({
			meta_z: when(editor.undo),
			meta_shift_z: when(editor.redo),
			meta_y: when(editor.redo),
			meta_a: when(selectAll),
			meta_c: when(editor.copy),
			meta_v: when(paste),
			meta_d: when(duplicate),
			meta_g: when(editor.group),
			meta_shift_g: when(editor.ungroup),
			delete: when(editor.remove),
			backspace: when(editor.remove),
			escape: when(editor.clearSelection),
			arrowleft: when(() => nudge(-1, 0)),
			arrowright: when(() => nudge(1, 0)),
			arrowup: when(() => nudge(0, -1)),
			arrowdown: when(() => nudge(0, 1)),
		});
	}

	return { selection, general, add, settings, shortcuts };
}
