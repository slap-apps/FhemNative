<script setup lang="ts">
	// Button (legacy/libs/fhem-components/src/lib/fhem-button): sends `sendCommand` raw when given, otherwise toggles
	// setOn / setOff on the device (or on its setReading) by whether the reading equals getOn, and shows iconOn / iconOff.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	// as the old fhemDeviceConfig: the reading when device and reading are set, else only the connection (raw commands)
	const fhem = useFhemDevice(props.uid, () => (i.value.device && i.value.reading
		? { device: i.value.device, reading: i.value.reading, need: 'reading' }
		: { device: i.value.device, need: 'connection' }));
	const on = computed(() => sameValue(fhem.value(), i.value.getOn));

	function press() {
		if (i.value.sendCommand) return fhem.command(i.value.sendCommand);
		const command = on.value ? i.value.setOff : i.value.setOn;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${command}` : command);
	}

	const label = computed(() => i.value.label || i.value.device);
	const radius = computed(() => corners(i.value));
	const size = computed(() => (i.value.iconOnly ? {} : { width: `${i.value.iconSize}px`, height: `${i.value.iconSize}px` }));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<button
		v-else type="button" :aria-label="i.iconOnly ? label : undefined" :aria-pressed="i.sendCommand ? undefined : on"
		class="flex size-full items-center justify-between gap-2 overflow-hidden rounded-[26px] bg-elevated px-3 text-left transition-colors [container-type:size] active:bg-accented"
		:style="{ borderRadius: radius, backgroundColor: i.buttonColor || undefined }" @click="press">
		<span v-if="!i.iconOnly" class="truncate text-[15px] font-medium text-highlighted" :style="{ color: i.labelColor || undefined }">{{ label }}</span>
		<UIcon
			:name="iconName(on ? i.iconOn : i.iconOff)" :class="[i.iconOnly ? 'mx-auto size-[60cqmin]' : 'flex-none', on ? 'text-primary' : 'text-muted']"
			:style="{ ...size, color: (on ? i.iconColorOn : i.iconColorOff) || undefined }"/>
	</button>
</template>
