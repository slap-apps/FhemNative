<script setup lang="ts">
	// Table (legacy fhem-table): a device's readings (all, or the listed readingValues) with value and time columns.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, need: 'device' }));
	const list = (value: string) => String(value ?? '').split(' ').join('').split(',');

	const header = computed(() => list(i.value.headerValues));
	const rows = computed(() => {
		const readings = fhem.device.value?.readings ?? {};
		const names = i.value.showAllReadings ? Object.keys(readings) : list(i.value.readingValues);
		return names.filter((name) => readings[name]).map((name) => ({ name, ...readings[name]! }));
	});
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else class="size-full overflow-y-auto rounded-[22px] bg-elevated">
		<table class="w-full text-left text-sm">
			<thead class="sticky top-0 bg-elevated text-xs text-muted">
				<tr>
					<th v-if="i.showReading" class="px-4 py-2.5 font-normal">{{ header[0] }}</th>
					<th v-if="i.showValue" class="px-4 py-2.5 font-normal">{{ header[1] }}</th>
					<th v-if="i.showTime" class="px-4 py-2.5 font-normal">{{ header[2] }}</th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="row in rows" :key="row.name" class="border-t border-default">
					<td v-if="i.showReading" class="px-4 py-2.5 text-toned">{{ row.name }}</td>
					<td v-if="i.showValue" class="px-4 py-2.5 font-medium text-highlighted">{{ row.Value }}</td>
					<td v-if="i.showTime" class="px-4 py-2.5 text-muted tabular-nums">{{ row.Time }}</td>
				</tr>
			</tbody>
		</table>
	</div>
</template>
