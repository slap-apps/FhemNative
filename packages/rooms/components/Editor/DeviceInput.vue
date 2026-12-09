<script setup lang="ts">
	import type { FhemDevice } from '@org/fhem';

	// A form input that names something of the component's FHEM device, by its kind (deviceFields in
	// utils/componentForm.ts): the device with a browser of FHEM's devices, a reading with the device's readings as
	// suggestions, or a value with chips (`get`: values the component's reading can have, `set`: the set commands).
	// Free text always works; the suggestions need a connection and stay away without one.
	const props = defineProps<{
		kind: 'device' | 'reading' | 'get' | 'set'
		/** the chosen device as FHEM knows it, null while unknown */
		device: FhemDevice | null
		/** the component's reading, which `get` values compare against */
		reading?: string
		/** the component's setReading, whose values `set` offers when it has a list (input:hdmi1,hdmi2) */
		setReading?: string
	}>();
	const value = defineModel<string>({ required: true });
	const { t } = useI18n();
	const browsing = ref(false);

	const text = (v: unknown) => (v === null || typeof v === 'object' ? '' : String(v));

	// readings: all while the field holds one of them exactly (so a filled field still offers the others), else filtered
	const readings = computed(() => Object.entries(props.device?.readings ?? {}).map(([label, reading]) => ({ label, value: text(reading.Value) })));
	const shownReadings = computed(() => {
		const query = (value.value ?? '').toLowerCase();
		return readings.value.some((r) => r.label === value.value) ? readings.value : readings.value.filter((r) => r.label.toLowerCase().includes(query));
	});

	const sets = computed(() => props.device?.sets ?? {});
	const current = computed(() => text(props.device?.readings[props.reading || 'state']?.Value));
	// a comma list (Button Multistate: "auto,eco,off") takes chips in and out; a single value is replaced by one
	const list = computed(() => ((value.value ?? '').includes(',') ? value.value.split(',').map((v) => v.trim()) : null));
	const isPicked = (chip: string) => (list.value ? list.value.includes(chip) : chip === value.value);
	function pick(chip: string) {
		if (!list.value) value.value = chip;
		else value.value = (isPicked(chip) ? list.value.filter((v) => v !== chip) : [...list.value, chip]).join(',');
	}
	const chips = computed(() => {
		if (props.kind === 'get') {
			const reading = props.reading || 'state';
			// a reading's own set values (input:hdmi1,hdmi2); for state the commands without arguments (on, off, …)
			const known = reading === 'state' ? Object.keys(sets.value).filter((name) => !sets.value[name]!.length) : sets.value[reading] ?? [];
			return [...new Set([current.value, ...known].filter(Boolean))];
		}
		if (props.kind === 'set') return props.setReading && sets.value[props.setReading]?.length ? sets.value[props.setReading]! : Object.keys(sets.value);
		return [];
	});
	const all = ref(false);
	const limit = 12;
</script>

<template>
	<div class="flex flex-col gap-2">
		<div v-if="kind === 'device'" class="flex gap-2">
			<UInput v-model="value" autocapitalize="off" spellcheck="false" class="min-w-0 flex-1"/>
			<UButton color="neutral" variant="soft" size="md" icon="i-lucide-list-tree" class="flex-none self-center" @click="browsing = true">{{ t('components.form.devices.choose') }}</UButton>
			<EditorDeviceBrowser v-model:open="browsing" :current="value" @pick="value = $event; browsing = false"/>
		</div>

		<UInputMenu
			v-else-if="kind === 'reading'" v-model="value" mode="autocomplete" :items="shownReadings" value-key="label" ignore-filter open-on-focus
			autocapitalize="off" spellcheck="false" class="w-full">
			<template #item-trailing="{ item }">
				<span class="max-w-32 truncate text-xs text-muted">{{ item.value }}</span>
			</template>
		</UInputMenu>

		<UInput v-else v-model="value" autocapitalize="off" spellcheck="false" class="w-full"/>

		<div v-if="chips.length" class="flex flex-wrap gap-1.5">
			<UButton
				v-for="chip in all ? chips : chips.slice(0, limit)" :key="chip" size="xs" color="neutral"
				:variant="isPicked(chip) ? 'solid' : 'soft'" :aria-pressed="isPicked(chip)" @click="pick(chip)">
				<span v-if="kind === 'get' && chip === current" class="size-1.5 rounded-full bg-primary" :title="t('components.form.devices.current')"/>
				{{ chip }}
				<span v-if="kind === 'get' && chip === current" class="sr-only">({{ t('components.form.devices.current') }})</span>
			</UButton>
			<UButton v-if="chips.length > limit" size="xs" color="neutral" variant="ghost" @click="all = !all">
				{{ all ? t('components.form.devices.less') : t('components.form.devices.more', { n: chips.length - limit }) }}
			</UButton>
		</div>
	</div>
</template>
