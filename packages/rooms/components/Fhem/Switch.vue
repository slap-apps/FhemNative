<script setup lang="ts">
	// Switch: a reading's on/off state with a toggle. Sets `setOn` / `setOff` on the device, or on `setReading` when
	// given (`set <device> <setReading> <value>`).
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
	// own colours of the room win over the theme
	const colors = computed(() => ({
		...(i.value.backgroundColorOn && { '--ui-primary': i.value.backgroundColorOn }),
		...(i.value.backgroundColorOff && { '--track-off': i.value.backgroundColorOff }),
		...(i.value.knobColorOn && { '--knob-on': i.value.knobColorOn }),
		...(i.value.knobColorOff && { '--knob-off': i.value.knobColorOff }),
		...(i.value.customLabelColors && i.value.labelColor && { '--label': i.value.labelColor }),
		...(i.value.customLabelColors && i.value.infoColor && { '--info': i.value.infoColor }),
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<!-- only the toggle switches; the label beside it is text -->
	<div v-else class="flex size-full items-center justify-between gap-3 px-1" :style="colors">
		<span class="min-w-0">
			<b class="block truncate text-[15px] font-medium text-(--label,var(--ui-text-highlighted))">{{ label }}</b>
			<span v-if="info" class="block truncate text-xs text-(--info,var(--ui-text-muted))">{{ info }}</span>
		</span>
		<button
			v-if="i.style === 'toggle'" type="button" role="switch" :aria-checked="on" :aria-label="label"
			class="relative mx-1 h-3.5 w-9 flex-none rounded-full transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
			:class="on ? 'bg-primary/45' : 'bg-(--track-off,var(--ui-border-accented))'" @click="toggle">
			<span
				class="absolute top-1/2 size-5 -translate-y-1/2 rounded-full shadow-[0_1px_4px_rgb(0_0_0/0.35)] transition-[left,background-color] duration-300 ease-[cubic-bezier(.22,1,.36,1)]"
				:class="on ? 'left-[calc(100%-0.875rem)] bg-(--knob-on,var(--ui-primary))' : '-left-1.5 bg-(--knob-off,var(--ui-text-toned))'"/>
		</button>
		<USwitch
			v-else :model-value="on" :aria-label="label"
			:ui="{ base: 'data-[state=unchecked]:bg-(--track-off,transparent)', thumb: 'data-[state=checked]:bg-(--knob-on,var(--ui-bg)) data-[state=unchecked]:bg-(--knob-off,var(--ui-text-muted))' }"
			@update:model-value="toggle"/>
	</div>
</template>
