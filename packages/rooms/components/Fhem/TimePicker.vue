<script setup lang="ts">
	// Time Picker (legacy/libs/fhem-components/src/lib/fhem-time-picker): shows a HH:MM reading; a press opens a sheet with
	// hours below maxHours and minutes below maxMinutes. Confirm sets the time on the device (or its setReading) when it
	// differs from the reading, as the old picker with actOnCallback.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const value = computed(() => String(fhem.value() ?? ''));

	const pad = (n: number) => String(n).padStart(2, '0');
	const hours = computed(() => Array.from({ length: Number(i.value.maxHours) }, (_, n) => pad(n)));
	const minutes = computed(() => Array.from({ length: Number(i.value.maxMinutes) }, (_, n) => pad(n)));
	const open = ref(false);
	const hour = ref('00');
	const minute = ref('00');

	function show() {
		const [h, m] = value.value.split(':');
		hour.value = h?.padStart(2, '0') ?? '00';
		minute.value = m?.padStart(2, '0') ?? '00';
		open.value = true;
	}
	function confirm() {
		open.value = false;
		const time = `${hour.value}:${minute.value}`;
		if (time === value.value) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${time}` : time);
	}

	const label = computed(() => (i.value.customLabels && i.value.label) || i.value.device);
	const info = computed(() => (i.value.customLabels && i.value.info) || '');
	const colors = computed(() => ({
		...(i.value.customLabelColors && i.value.labelColor && { '--label': i.value.labelColor }),
		...(i.value.customLabelColors && i.value.infoColor && { '--info': i.value.infoColor }),
		...(i.value.customLabelColors && i.value.timeColor && { '--time': i.value.timeColor }),
	}));
</script>

<template>
	<!-- one root: the sheet teleports out of it -->
	<div class="size-full">
		<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
		<button v-else type="button" class="flex size-full items-center justify-between gap-3 px-1 text-left" :style="colors" @click="show">
			<span class="min-w-0">
				<b class="block truncate text-[15px] font-medium text-(--label,var(--ui-text-highlighted))">{{ label }}</b>
				<span v-if="info" class="block truncate text-xs text-(--info,var(--ui-text-muted))">{{ info }}</span>
			</span>
			<span class="flex-none rounded-full bg-elevated px-3 py-1.5 text-[15px] font-medium tabular-nums text-(--time,var(--ui-text-highlighted))">{{ value }}</span>
		</button>
		<Sheet v-model:open="open" as="form" :title="label" :subtitle="info" @submit="confirm">
			<div class="flex items-center justify-center gap-3 rounded-[22px] bg-accented p-4 text-2xl font-medium">
				<USelect v-model="hour" :items="hours" :aria-label="$t('fhemUi.hours')" size="xl" class="w-24"/>
				<span aria-hidden="true">:</span>
				<USelect v-model="minute" :items="minutes" :aria-label="$t('fhemUi.minutes')" size="xl" class="w-24"/>
			</div>
			<template #actions>
				<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ i.cancelBtn }}</UButton>
				<UButton type="submit" size="lg">{{ i.confirmBtn }}</UButton>
			</template>
		</Sheet>
	</div>
</template>
