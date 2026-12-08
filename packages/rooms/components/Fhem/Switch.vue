<script setup lang="ts">
	// Switch (legacy/libs/fhem-components/src/lib/fhem-switch): a reading's on/off state with a toggle. Sets `setOn` /
	// `setOff` on the device, or on `setReading` when given (`set <device> <setReading> <value>`, as the old app).
	// The reference for the other components: props `uid` + `inputs` (complete, see Component.vue), the device through
	// useFhemDevice, FhemState while it isn't ready, theme colours unless the room sets its own.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const on = computed(() => sameValue(fhem.value(), i.value.getOn));

	function toggle() {
		const command = on.value ? i.value.setOff : i.value.setOn;
		if (i.value.setReading) fhem.set(`${i.value.setReading} ${command}`);
		else fhem.set(command);
	}

	const label = computed(() => (i.value.customLabels && i.value.label) || i.value.device);
	const info = computed(() => (i.value.customLabels && i.value.info) || '');
	// own colours of the room win over the theme: primary is the track when on
	const colors = computed(() => ({
		...(i.value.backgroundColorOn && { '--ui-primary': i.value.backgroundColorOn }),
		...(i.value.customLabelColors && i.value.labelColor && { '--label': i.value.labelColor }),
		...(i.value.customLabelColors && i.value.infoColor && { '--info': i.value.infoColor }),
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<!-- the whole row toggles; the switch is the control keyboards and screen readers use -->
	<div v-else class="flex size-full cursor-pointer items-center justify-between gap-3 px-1" :style="colors" @click="toggle">
		<span class="min-w-0">
			<b class="block truncate text-[15px] font-medium text-(--label,var(--ui-text-highlighted))">{{ label }}</b>
			<span v-if="info" class="block truncate text-xs text-(--info,var(--ui-text-muted))">{{ info }}</span>
		</span>
		<USwitch :model-value="on" :aria-label="label" @update:model-value="toggle" @click.stop/>
	</div>
</template>
