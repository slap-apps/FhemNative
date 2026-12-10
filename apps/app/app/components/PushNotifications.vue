<script setup lang="ts">
	import type { FhemDevice } from '@org/fhem';
	import type { PushRule } from '~/composables/useRemote';

	// The settings' push notifications (FhemNative Plus, with remote access): whether this device gets them, and the rules
	// FHEM's relay module watches (its pushRules attribute), made here: when <device> <reading> changes, starts to equal,
	// differ from, rise above or fall below a value, a notification with a title and a text ({value}, {device},
	// {reading} filled in), to all of the user's devices or the ones the rule names (`to`). This device has a name the
	// rules show it by. Editing needs a connection to FHEM, at home or through the relay.
	const { t, te } = useI18n();
	const toast = useToast();
	const { status } = useFhem();
	const { client } = useConnection();
	const { readRules, writeRules, save } = useRemote();
	const push = usePush();

	const rules = ref<PushRule[] | null>(null);
	const unsaved = ref(false);
	const load = async () => (rules.value = status.value === 'connected' ? await readRules() : null);
	watch(status, load, { immediate: true });

	// this device
	const busy = ref(false);
	async function toggle(on: boolean) {
		busy.value = true;
		const error = on ? await push.enable() : (await push.disable(), null);
		busy.value = false;
		if (error) toast.add({ title: t('push.title'), description: t(`push.error.${error}`), color: 'error' });
	}
	// this device's name, saved when the field is left
	const nameDraft = ref('');
	watch(() => push.thisDevice.value?.name, (name) => (nameDraft.value = name ?? ''), { immediate: true });
	async function renameThis() {
		const device = push.thisDevice.value;
		if (device && nameDraft.value.trim() && nameDraft.value.trim() !== device.name) await push.rename(device.id, nameDraft.value);
	}
	const deviceItems = computed(() => push.devices.value.map((d) => ({ value: d.id, label: d.name || t('push.unnamed') })));
	const recipients = (r: PushRule) => (r.to ?? []).map((id) => push.devices.value.find((d) => d.id === id)?.name || t('push.gone')).join(', ');

	const deviceHint = computed(() => (!push.supported ? t('push.unsupported') : push.permission.value === 'denied' ? t('push.blocked') : t('push.deviceHint')));

	// a rule in the sheet: a copy, or a new one
	const conditions = computed(() => (['any', 'eq', 'ne', 'gt', 'lt'] as const).map((value) => ({ value, label: t(`push.when.${value}`) })));
	const editing = ref<PushRule | null>(null);
	const isNew = ref(false);
	function edit(rule?: PushRule) {
		isNew.value = !rule;
		editing.value = rule ? { ...rule, to: [...(rule.to ?? [])] } : { id: crypto.randomUUID().slice(0, 8), device: '', reading: 'state', when: 'eq', value: '', title: '', text: '', to: [] };
	}
	const complete = computed(() => {
		const r = editing.value;
		return !!r && !!r.device.trim() && !!r.reading.trim() && !!r.title.trim() && (r.when === 'any' || !!r.value?.trim());
	});
	const describe = (r: PushRule) => `${r.device} · ${r.reading} ${t(`push.when.${r.when}`)}${r.when === 'any' ? '' : ` ${r.value}`}${r.to?.length ? ` → ${recipients(r)}` : ''}`;

	// the chosen device, for the inputs' suggestions (as the component editor does)
	const fhemDevice = shallowRef<FhemDevice | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	watch(() => editing.value?.device, (name) => {
		clearTimeout(timer);
		if (fhemDevice.value?.device !== name) fhemDevice.value = null;
		if (!name || !/^[\w.]+$/.test(name) || status.value !== 'connected') return;
		timer = setTimeout(async () => (fhemDevice.value = (await client.value?.getDevice(name)) ?? null), 300);
	});

	const writing = ref(false);
	async function store(next: PushRule[]) {
		writing.value = true;
		const error = await writeRules(next);
		writing.value = false;
		if (error) {
			const key = `remote.error.${error}`;
			return toast.add({ title: t('push.title'), description: te(key) ? t(key) : t('remote.error.other', { message: error }), color: 'error' });
		}
		editing.value = null;
		unsaved.value = true;
		await load();
	}
	const clean = (r: PushRule): PushRule => ({
		id: r.id, device: r.device.trim(), reading: r.reading.trim(), when: r.when,
		...(r.when !== 'any' && { value: r.value?.trim() }), title: r.title.trim(), ...(r.text?.trim() && { text: r.text.trim() }),
		...(r.to?.length && { to: r.to }),
	});
	const saveRule = () => store(isNew.value ? [...(rules.value ?? []), clean(editing.value!)] : (rules.value ?? []).map((r) => (r.id === editing.value!.id ? clean(editing.value!) : r)));
	const deleteRule = () => store((rules.value ?? []).filter((r) => r.id !== editing.value!.id));
	async function saveConfig() {
		if ((await save()) !== null) unsaved.value = false;
	}
</script>

<template>
	<div>
		<h2 class="mt-8 px-2 text-[13px] text-muted">{{ t('push.title') }}</h2>
		<div class="mt-3 overflow-hidden rounded-[22px] bg-elevated">
			<SettingsRow :title="t('push.device')" :hint="deviceHint">
				<USwitch :model-value="push.subscribed.value" :disabled="!push.supported || busy" :loading="busy" :aria-label="t('push.device')" @update:model-value="toggle"/>
			</SettingsRow>
			<SettingsRow v-if="push.thisDevice.value" :title="t('push.name')" :hint="t('push.nameHint')">
				<UInput v-model="nameDraft" maxlength="60" :aria-label="t('push.name')" class="w-40" @blur="renameThis" @keydown.enter="renameThis"/>
			</SettingsRow>
			<template v-if="rules">
				<SettingsRow v-for="rule in rules" :key="rule.id" :title="rule.title" :hint="describe(rule)" @click="edit(rule)">
					<UIcon name="i-lucide-chevron-right" class="size-5 flex-none text-muted"/>
				</SettingsRow>
				<button type="button" class="flex w-full items-center gap-2 border-t border-default py-3.5 pl-5 text-[15px] font-medium text-primary" @click="edit()">
					<UIcon name="i-lucide-plus" class="size-4"/>{{ t('push.add') }}
				</button>
				<SettingsRow v-if="unsaved" :title="t('remote.save')" :hint="t('push.saveHint')" @click="saveConfig">
					<UIcon name="i-lucide-save" class="size-5 flex-none text-primary"/>
				</SettingsRow>
			</template>
			<SettingsRow v-else :title="t('push.rules')" :hint="t('push.offline')"/>
		</div>

		<Sheet :open="!!editing" :title="isNew ? t('push.add') : t('push.edit')" :subtitle="t('push.editText')" @update:open="!$event && (editing = null)">
			<div v-if="editing" class="flex flex-col gap-4 px-2">
				<UFormField :label="t('push.fields.device')">
					<EditorDeviceInput v-model="editing.device" kind="device" :device="fhemDevice"/>
				</UFormField>
				<UFormField :label="t('push.fields.reading')">
					<EditorDeviceInput v-model="editing.reading" kind="reading" :device="fhemDevice"/>
				</UFormField>
				<UFormField :label="t('push.fields.when')">
					<USelect v-model="editing.when" :items="conditions" class="w-full"/>
				</UFormField>
				<UFormField v-if="editing.when !== 'any'" :label="t('push.fields.value')">
					<EditorDeviceInput v-model="editing.value!" kind="get" :device="fhemDevice" :reading="editing.reading"/>
				</UFormField>
				<UFormField :label="t('push.fields.title')">
					<UInput v-model="editing.title" maxlength="100" class="w-full"/>
				</UFormField>
				<UFormField :label="t('push.fields.text')" :description="t('push.fields.textHint')">
					<UInput v-model="editing.text" maxlength="500" class="w-full"/>
				</UFormField>
				<UFormField :label="t('push.fields.to')" :description="t('push.fields.toHint')">
					<USelectMenu v-model="editing.to" :items="deviceItems" value-key="value" multiple :placeholder="t('push.allDevices')" class="w-full"/>
				</UFormField>
			</div>
			<template #actions>
				<UButton v-if="!isNew" color="error" variant="soft" size="lg" :disabled="writing" @click="deleteRule">{{ t('push.delete') }}</UButton>
				<UButton color="neutral" variant="soft" size="lg" :disabled="writing" @click="editing = null">{{ t('import.cancel') }}</UButton>
				<UButton size="lg" :disabled="!complete" :loading="writing" @click="saveRule">{{ t('push.save') }}</UButton>
			</template>
		</Sheet>
	</div>
</template>
