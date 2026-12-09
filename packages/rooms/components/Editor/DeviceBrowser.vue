<script setup lang="ts">
	import type { FhemDevice } from '@org/fhem';

	// FHEM's devices grouped by their `room` attribute (a device in several rooms is listed in each, one without under
	// "no room"), with a search over name, alias, TYPE and room; picking one emits its name. A pane over the component
	// form. Rooms start folded (only the current device's is open), so hundreds of devices render as a few headers.
	const open = defineModel<boolean>('open', { required: true });
	const props = defineProps<{ current?: string }>();
	const emit = defineEmits<{ pick: [name: string] }>();
	const { t } = useI18n();
	const { client, status } = useConnection();

	interface Row { name: string, alias: string, type: string, state: string, rooms: string[], icon: string, text: string }
	const rows = shallowRef<Row[] | null>(null);
	const loading = ref(false);
	const search = ref('');
	const unfolded = ref<Record<string, boolean>>({});

	// an icon by TYPE and name, first match wins
	const icons: Array<[RegExp, string]> = [
		[/therm|heiz|heat|climate|klima|desired|CUL_HM.*RT|MAX|FBDECT.*HKR/i, 'i-lucide-thermometer'],
		[/light|licht|lamp|hue|dimmer|wifilight|led|tradfri/i, 'i-lucide-lightbulb'],
		[/rollo|blind|shutter|jalousie|cover/i, 'i-lucide-blinds'],
		[/plug|steckdose|socket|fbdect|shelly|sonoff|tasmota|switch|schalter/i, 'i-lucide-plug'],
		[/weather|wetter|proplanta|forecast/i, 'i-lucide-cloud-sun'],
		[/sonos|yamaha|denon|avr|\bav\b|tv|media|music|musik|speaker|kodi/i, 'i-lucide-speaker'],
		[/door|tür|window|fenster|contact/i, 'i-lucide-door-open'],
		[/sensor|lacrosse|netatmo|motion|bewegung|temp/i, 'i-lucide-gauge'],
		[/timer|weekday|\bat\b|doif|notify|watchdog/i, 'i-lucide-timer'],
		[/fhemweb|telnet|websocket|global|filelog|dblog|autocreate|eventtypes/i, 'i-lucide-server'],
	];
	const iconOf = (text: string) => icons.find(([pattern]) => pattern.test(text))?.[1] ?? 'i-lucide-cpu';

	function toRow(device: FhemDevice): Row {
		const type = String(device.internals.TYPE ?? '');
		const alias = String(device.attributes.alias ?? '');
		const rooms = String(device.attributes.room ?? '').split(',').map((room) => room.trim()).filter(Boolean);
		const state = String(device.internals.STATE ?? device.readings.state?.Value ?? '');
		return { name: device.device, alias, type, state, rooms, icon: iconOf(`${type} ${device.device}`), text: `${device.device} ${alias} ${type} ${rooms.join(' ')}`.toLowerCase() };
	}

	async function load() {
		if (status.value !== 'connected' || !client.value) return;
		loading.value = true;
		rows.value = (await client.value.listDevices()).map(toRow).sort((a, b) => a.name.localeCompare(b.name));
		loading.value = false;
	}
	watch(open, (value) => {
		if (!value) return;
		search.value = '';
		unfolded.value = {};
		load();
	});
	watch(status, (value) => { if (open.value && value === 'connected' && !rows.value) load(); });

	const noRoom = computed(() => t('components.form.devices.noRoom'));
	const groups = computed(() => {
		const query = search.value.trim().toLowerCase();
		const byRoom = new Map<string, Row[]>();
		for (const row of rows.value ?? []) {
			if (query && !row.text.includes(query)) continue;
			for (const room of row.rooms.length ? row.rooms : [noRoom.value]) {
				if (!byRoom.has(room)) byRoom.set(room, []);
				byRoom.get(room)!.push(row);
			}
		}
		return [...byRoom].map(([room, list]) => ({ room, list }))
			.sort((a, b) => Number(a.room === noRoom.value) - Number(b.room === noRoom.value) || a.room.localeCompare(b.room));
	});
	// searching opens every room; otherwise the current device's room
	const isOpen = (group: { room: string, list: Row[] }) =>
		unfolded.value[group.room] ?? (!!search.value.trim() || group.list.some((row) => row.name === props.current));
</script>

<template>
	<SidePane v-model:open="open" :title="t('components.form.devices.title')" :subtitle="current || undefined" :close-label="t('components.form.cancel')">
		<UInput v-model="search" icon="i-lucide-search" :placeholder="t('components.form.devices.search')" autocapitalize="off" spellcheck="false" class="sticky top-0 z-10 w-full" autofocus/>

		<div v-if="status !== 'connected' && !rows" class="flex flex-col items-center gap-2 px-6 py-8 text-center text-sm text-muted">
			<UIcon name="i-lucide-unplug" class="size-8"/>
			{{ t('components.form.devices.notConnected') }}
		</div>
		<div v-else-if="loading" class="flex items-center justify-center gap-2 py-8 text-sm text-muted">
			<UIcon name="i-lucide-loader-circle" class="size-5 animate-spin"/>
			{{ t('components.form.devices.loading') }}
		</div>
		<p v-else-if="!rows?.length" class="px-2 py-8 text-center text-sm text-muted">{{ t('components.form.devices.empty') }}</p>
		<p v-else-if="!groups.length" class="px-2 py-8 text-center text-sm text-muted">{{ t('components.form.devices.noMatch', { query: search.trim() }) }}</p>

		<template v-else>
			<section v-for="group in groups" :key="group.room">
				<button
					type="button" class="flex w-full items-center justify-between gap-2 px-2 text-[13px] text-muted"
					:aria-expanded="isOpen(group)" @click="unfolded[group.room] = !isOpen(group)">
					<span class="min-w-0 truncate">{{ group.room }} <span class="text-dimmed">· {{ t('components.form.devices.count', { n: group.list.length }, group.list.length) }}</span></span>
					<UIcon name="i-lucide-chevron-down" class="size-4 flex-none transition-transform" :class="isOpen(group) && 'rotate-180'"/>
				</button>
				<div v-if="isOpen(group)" class="mt-2 overflow-hidden rounded-[22px] bg-accented">
					<button
						v-for="row in group.list" :key="row.name" type="button" :aria-current="row.name === current || undefined"
						class="flex w-full items-center gap-3 px-4 py-2.5 text-left not-first:border-t not-first:border-default hover:bg-(--ui-bg-elevated)/50 aria-[current]:bg-primary/10"
						@click="emit('pick', row.name)">
						<UIcon :name="row.icon" class="size-5 flex-none text-muted"/>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-[15px] font-medium">{{ row.name }}</span>
							<span class="block truncate text-xs text-muted">{{ [row.alias, row.type, row.rooms.join(', ')].filter(Boolean).join(' · ') }}</span>
						</span>
						<span v-if="row.state" class="max-w-28 flex-none truncate rounded-full bg-default px-2 py-0.5 text-xs text-muted">{{ row.state }}</span>
					</button>
				</div>
			</section>
		</template>

		<template #actions>
			<UButton color="neutral" variant="ghost" size="lg" icon="i-lucide-refresh-cw" :disabled="status !== 'connected' || loading" @click="load">{{ t('components.form.devices.reload') }}</UButton>
			<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ t('components.form.cancel') }}</UButton>
		</template>
	</SidePane>
</template>
