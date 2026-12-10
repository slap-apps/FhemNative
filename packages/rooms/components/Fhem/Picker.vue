<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Picker: the Popup's twin that opens page 0 in a bottom sheet. With a device the button shows whether `reading` equals `getOn`, and with `openOnReading` the sheet
	// opens and closes with it.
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
		width: `min(${frame.width.value}px - 2.25rem, max(280px, ${(frame.width.value * i.value.width) / 100}px))`,
		height: `min(${frame.height.value}px - 8rem, max(280px, ${(frame.height.value * i.value.height) / 100}px) - 4rem)`,
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<button
		v-else type="button" class="grid size-full place-items-center overflow-hidden transition-colors [container-type:size]"
		:class="on ? 'bg-primary text-(--fn-on-primary)' : 'bg-elevated text-highlighted'"
		:style="{ borderRadius: radius, background: (on ? i.backgroundColorOn : i.backgroundColorOff) || undefined, color: (on ? i.iconColorOn : i.iconColorOff) || undefined }"
		:aria-label="i.headline || 'Picker'" :aria-expanded="open" @click="open = !open">
		<UIcon :name="iconName(on ? i.iconOn : i.iconOff)" class="size-[60cqmin]"/>
	</button>
	<!-- Sheet.vue's look, but as wide as the room asks (w-fit centres the fixed box between inset-x-0). While editing not
		 modal and above the editor's bar, so the bar stays usable for the components inside; closed by its ✕ then -->
	<UDrawer
		v-model:open="open" :portal="frame.portal.value" inset :title="i.headline || 'Picker'" :handle="false" :modal="!editing" :overlay="!editing" :dismissible="!editing"
		:ui="{ content: ['inset-x-0 mx-auto w-fit max-w-none rounded-[40px] bg-elevated p-2 pb-5 ring-0', editing ? 'mb-[calc(5.5rem+env(safe-area-inset-bottom))]' : 'mb-[max(0.625rem,env(safe-area-inset-bottom))]'].join(' '), overlay: 'bg-(--ui-bg)/80' }">
		<template #content>
			<div class="relative px-5 pt-6 pb-1 text-center">
				<span class="absolute top-2.5 left-1/2 h-1 w-9.5 -translate-x-1/2 rounded-full bg-accented"/>
				<UButton v-if="editing" icon="i-lucide-x" color="neutral" variant="soft" class="absolute top-3 right-3" :aria-label="$t('editor.close')" @click="open = false"/>
				<h2 v-if="i.headline" class="text-[22px] font-medium tracking-tight break-words">{{ i.headline }}</h2>
			</div>
			<div class="relative mx-auto overflow-y-auto" :style="area">
				<!-- its own right-click menu: the room's one doesn't reach into the sheet -->
				<EditorContextMenu :room="containers?.[0]?.containerUID ?? uid">
					<RoomCanvas :components="containers?.[0]?.components ?? []" :container="containers?.[0]?.containerUID ?? uid"/>
				</EditorContextMenu>
			</div>
		</template>
	</UDrawer>
</template>
