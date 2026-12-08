<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Picker (legacy fhem-picker): the Popup's twin that opens page 0 in a bottom sheet (the old picker rose from the
	// bottom edge). With a device the button shows whether `reading` equals `getOn`, and with `openOnReading` the sheet
	// opens and closes with it.
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => (i.value.device ? { device: i.value.device, reading: i.value.reading, need: i.value.reading ? 'reading' : 'device' } : null));
	const on = computed(() => sameValue(fhem.value(), i.value.getOn));
	const open = ref(false);
	watch(on, (value) => {
		if (i.value.openOnReading) open.value = value;
	}, { immediate: true });

	const radius = computed(() => corners(i.value));
	// as the old modal: `width` × `height` percent of the screen, at least 280px, its title row (4rem) included
	const area = computed(() => ({
		width: `min(100vw - 2.25rem, max(280px, ${i.value.width}vw))`,
		height: `min(100dvh - 8rem, max(280px, ${i.value.height}dvh) - 4rem)`,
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
	<!-- Sheet.vue's look, but as wide as the room asks (w-fit centres the fixed box between inset-x-0) -->
	<UDrawer
		v-model:open="open" inset :title="i.headline || 'Picker'" :handle="false"
		:ui="{ content: 'inset-x-0 mx-auto mb-[max(0.625rem,env(safe-area-inset-bottom))] w-fit max-w-none rounded-[40px] bg-elevated p-2 pb-5 ring-0', overlay: 'bg-(--ui-bg)/80' }">
		<template #content>
			<div class="relative px-5 pt-6 pb-1 text-center">
				<span class="absolute top-2.5 left-1/2 h-1 w-9.5 -translate-x-1/2 rounded-full bg-accented"/>
				<h2 v-if="i.headline" class="text-[22px] font-medium tracking-tight break-words">{{ i.headline }}</h2>
			</div>
			<div class="relative mx-auto overflow-y-auto" :style="area">
				<RoomCanvas :components="containers?.[0]?.components ?? []" :container="containers?.[0]?.containerUID ?? uid"/>
			</div>
		</template>
	</UDrawer>
</template>
