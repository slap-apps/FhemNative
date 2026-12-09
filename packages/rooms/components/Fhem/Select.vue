<script setup lang="ts">
	// Select: picks one of `items` (the room's own list) or, without
	// it, of the device's `options` reading, both split at `seperator`; `alias` names them. Shows and sets the reading.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const split = (list: string) => list.replace(/\s/g, '').split(i.value.seperator);
	const items = computed(() => {
		const list = String(i.value.items || (fhem.value(i.value.options) ?? ''));
		const alias = i.value.alias ? split(i.value.alias) : [];
		return list ? split(list).map((value, n) => ({ value, label: alias[n] || value })) : [];
	});
	const current = computed(() => {
		const value = i.value.reading ? fhem.value() : undefined;
		return value === undefined ? undefined : String(value);
	});
	// shown when the value isn't one of the items (the stored input is spelled `placehoder`)
	const placeholder = computed(() => current.value ?? (i.value.placehoder || i.value.device));

	function select(value: unknown) {
		if (value === current.value) return;
		fhem.set(i.value.setReading ? `${i.value.setReading} ${value}` : value);
	}

	// the room's own colours, for the field and (portalled) its list
	const colors = computed(() => ({
		...(i.value.selectColor && { '--sel': i.value.selectColor }),
		...(i.value.selectActiveColor && { '--sel-active': i.value.selectActiveColor }),
		...(i.value.labelColor && { '--label': i.value.labelColor }),
		...(i.value.iconColor && { '--icon': i.value.iconColor }),
	}));
	const content = computed(() => ({ side: 'bottom' as const, style: colors.value }));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<USelect
		v-else :model-value="current" :items="items" :placeholder="placeholder" :aria-label="i.device" variant="none" :content="content" :style="colors"
		:ui="{
			base: 'size-full rounded-[26px] bg-(--sel,var(--ui-bg-elevated)) px-4 text-[15px] font-medium',
			value: 'text-(--label,var(--ui-text-highlighted))',
			placeholder: 'text-(--label,var(--ui-text-highlighted))',
			trailingIcon: 'text-(--icon,var(--ui-text-muted))',
			content: 'rounded-2xl bg-(--sel,var(--ui-bg-elevated)) ring-0',
			item: 'text-(--label,var(--ui-text)) data-[state=checked]:before:bg-(--sel-active,var(--ui-bg-accented)) data-highlighted:not-data-disabled:before:bg-[color-mix(in_oklch,var(--sel-active,var(--ui-bg-accented))_60%,transparent)]',
			itemTrailingIcon: 'text-(--icon,var(--ui-primary))',
		}"
		@update:model-value="select"/>
</template>
