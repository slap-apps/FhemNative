<script setup lang="ts">
	import TimeDial from './_parts/TimeDial.vue';
	import TimeWheel from './_parts/TimeWheel.vue';

	// Time Picker: shows a HH:MM reading; a press opens a sheet with hours below maxHours and minutes below maxMinutes,
	// as wheels (pickerStyle 'wheel', the default) or on a clock dial ('dial'). Confirm sets the time on the device (or
	// its setReading) when it differs from the reading.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	// sheets open in the host's frame, if it has one (useRoomFrame)
	const frame = useRoomFrame();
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
		<Sheet v-model:open="open" :portal="frame.portal.value" as="form" :title="label" :subtitle="info" @submit="confirm">
			<!-- data-vaul-no-drag: dragging the dial or the wheels turns them instead of moving the sheet -->
			<TimeDial v-if="i.pickerStyle === 'dial'" data-vaul-no-drag v-model:hour="hour" v-model:minute="minute" :hours="hours" :minutes="minutes"/>
			<div v-else class="relative flex items-center justify-center gap-2 py-1" data-vaul-no-drag>
				<!-- the band behind the wheels' middle row: the picked time -->
				<span class="pointer-events-none absolute inset-x-3 top-1/2 h-9 -translate-y-1/2 rounded-xl bg-accented"/>
				<TimeWheel v-model="hour" :values="hours" :label="$t('fhemUi.hours')" class="relative"/>
				<span class="relative pb-0.5 text-[23px] text-highlighted" aria-hidden="true">:</span>
				<TimeWheel v-model="minute" :values="minutes" :label="$t('fhemUi.minutes')" class="relative"/>
			</div>
			<template #actions>
				<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ i.cancelBtn }}</UButton>
				<UButton type="submit" size="lg">{{ i.confirmBtn }}</UButton>
			</template>
		</Sheet>
	</div>
</template>
