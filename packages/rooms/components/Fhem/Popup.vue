<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Popup: a button that opens page 0 in a centred modal. With a device the button shows whether
	// `reading` equals `getOn`, and with `openOnReading` the modal opens and closes with it.
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device ? { device: i.value.device, reading: i.value.reading, need: i.value.reading ? 'reading' : 'device' } : null));
	const on = computed(() => sameValue(fhem.value(), i.value.getOn));
	const open = ref(false);
	useCloseOnBack(open);
	const editor = useEditor();
	const editing = editor.editing;
	watch(() => open.value && editing.value, (now, before) => now !== !!before && editor.containerOpen(now));
	onBeforeUnmount(() => open.value && editing.value && editor.containerOpen(false));
	watch(on, (value) => {
		if (i.value.openOnReading) open.value = value;
	}, { immediate: true });

	const radius = computed(() => corners(i.value));
	// `width` × `height` percent of the screen (or the host's frame), at least 280px, its title row (4rem) included
	const frame = useRoomFrame();
	const area = computed(() => ({
		width: `min(${frame.width.value}px - 2rem, max(280px, ${(frame.width.value * i.value.width) / 100}px))`,
		height: `min(${frame.height.value}px - 6rem, max(280px, ${(frame.height.value * i.value.height) / 100}px) - 4rem)`,
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<button
		v-else type="button" class="grid size-full place-items-center overflow-hidden transition-colors [container-type:size]"
		:class="on ? 'bg-primary text-(--fn-on-primary)' : 'bg-elevated text-highlighted'"
		:style="{ borderRadius: radius, background: (on ? i.backgroundColorOn : i.backgroundColorOff) || undefined, color: (on ? i.iconColorOn : i.iconColorOff) || undefined }"
		:aria-label="i.headline || 'Popup'" :aria-expanded="open" @click="open = !open">
		<UIcon :name="iconName(on ? i.iconOn : i.iconOff)" class="size-[60cqmin]"/>
	</button>
	<!-- while editing not modal, so the editor's bar (above it) stays usable for the components inside -->
	<UModal
		v-model:open="open" :portal="frame.portal.value" :title="i.headline || 'Popup'" :modal="!editing" :overlay="!editing" :dismissible="!editing" :ui="{ content: 'w-fit max-w-none divide-none rounded-[26px] bg-elevated ring-0', body: 'p-0 sm:p-0' }">
		<template #body>
			<div class="relative overflow-y-auto" :style="area">
				<!-- its own right-click menu: the room's one doesn't reach into the dialog -->
				<EditorContextMenu :room="containers?.[0]?.containerUID ?? uid">
					<RoomCanvas :components="containers?.[0]?.components ?? []" :container="containers?.[0]?.containerUID ?? uid"/>
				</EditorContextMenu>
			</div>
		</template>
	</UModal>
</template>
