<script setup lang="ts">
	// Button Multistate (legacy/libs/fhem-components/src/lib/fhem-button-multistate): the reading's value picks its place
	// in getOn (comma list), which picks the icon and colours; a press sets the value after it in setOn, wrapping around.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	// the old commaListToArray: drops spaces, splits at commas
	const list = (value: unknown) => String(value).split(' ').join('').split(',');
	const getOn = computed(() => list(i.value.getOn));
	const setOn = computed(() => list(i.value.setOn));
	const at = computed(() => getOn.value.findIndex((value) => sameValue(fhem.value(), value)));
	// the entry for the current state, else the first one ('' = theme)
	const pick = (values: string[]) => (at.value >= 0 && values[at.value]) || values[0] || undefined;

	function press() {
		if (at.value < 0) return;
		// as before: the current getOn value is looked up in setOn, and the one after it is sent
		const command = setOn.value[setOn.value.indexOf(getOn.value[at.value]!) + 1] || setOn.value[0];
		fhem.set(i.value.setReading ? `${i.value.setReading} ${command}` : command);
	}

	const label = computed(() => i.value.label || i.value.device);
	const icon = computed(() => (at.value >= 0 && i.value.icons[at.value]) || 'add-circle');
	const radius = computed(() => corners(i.value));
	const size = computed(() => (i.value.iconOnly ? {} : { width: `${i.value.iconSize}px`, height: `${i.value.iconSize}px` }));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<button
		v-else type="button" :aria-label="i.iconOnly ? label : undefined"
		class="flex size-full items-center justify-between gap-2 overflow-hidden rounded-[26px] bg-elevated px-3 text-left transition-colors [container-type:size] active:bg-accented"
		:style="{ borderRadius: radius, backgroundColor: pick(i.buttonColors) }" @click="press">
		<span v-if="!i.iconOnly" class="truncate text-[15px] font-medium text-highlighted" :style="{ color: pick(i.labelColors) }">{{ label }}</span>
		<UIcon
			:name="iconName(icon)" class="text-primary" :class="i.iconOnly ? 'mx-auto size-[60cqmin]' : 'flex-none'"
			:style="{ ...size, color: pick(i.iconColors) }"/>
	</button>
</template>
