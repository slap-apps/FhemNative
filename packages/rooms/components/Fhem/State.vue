<script setup lang="ts">
	import type { DeviceState } from '../../composables/useFhemDevice';

	// What a component shows instead of itself while it can't: loading, no connection, device or reading missing
	// (the old app's error levels 1–3), or a component this version doesn't know. Small boxes get only the icon.
	const props = defineProps<{ state: DeviceState | 'unknown', label?: string }>();
	const { t } = useI18n();
	const icon = computed(() => ({ offline: 'i-lucide-wifi-off', 'no-device': 'i-lucide-circle-help', 'no-reading': 'i-lucide-circle-help', unknown: 'i-lucide-puzzle' } as Record<string, string>)[props.state]);
	const text = computed(() => props.state === 'ready' || props.state === 'loading' ? '' : t(`fhemState.${props.state}`, { name: props.label ?? '' }));
</script>

<template>
	<div v-if="state === 'loading'" class="size-full animate-pulse rounded-2xl bg-elevated"/>
	<div v-else class="@container flex size-full items-center gap-2 overflow-hidden rounded-2xl border border-dashed border-accented px-2.5 text-xs text-muted" :title="text">
		<UIcon :name="icon!" class="size-4 flex-none"/>
		<span class="hidden truncate @[7rem]:inline">{{ text }}</span>
	</div>
</template>
