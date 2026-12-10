<script setup lang="ts">
	import { type ConnectionProfile, testConnection } from '@org/fhem';

	// Adds or edits one connection profile: `index` is the profile's place in the list, null for a new one.
	const open = defineModel<boolean>('open', { required: true });
	const props = defineProps<{ index: number | null }>();
	const { profiles } = useSettings();
	const { t } = useI18n();

	const form = ref<ConnectionProfile>(defaultProfile());
	const test = ref<'idle' | 'running' | boolean>('idle');
	watch(open, (value) => {
		if (!value) return;
		form.value = { ...(props.index === null ? defaultProfile() : profiles.value[props.index]!) };
		test.value = 'idle';
	});
	// an https page (app.fhemnative.de) doesn't try ws://: the profile is kept, but only used from FHEM's own copy
	const needsWss = computed(() => insecureOnHttps(form.value));

	async function runTest() {
		if (needsWss.value) return (test.value = false);
		test.value = 'running';
		test.value = await testConnection(form.value);
	}
	function save() {
		const list = [...profiles.value];
		if (props.index === null) list.push({ ...form.value });
		else list[props.index] = { ...form.value };
		profiles.value = list;
		open.value = false;
	}
	function remove() {
		profiles.value = profiles.value.filter((_, i) => i !== props.index);
		open.value = false;
	}
</script>

<template>
	<Sheet v-model:open="open" as="form" :title="index === null ? t('profile.new') : t('profile.title')" :subtitle="form.name || form.IP || undefined" @submit="save">
		<div class="flex flex-col gap-3 rounded-[22px] bg-accented p-4">
			<UFormField :label="t('profile.name')" :hint="t('profile.nameHint')">
				<UInput v-model.trim="form.name" :placeholder="t('profile.namePlaceholder')" autocomplete="off" class="w-full" size="lg"/>
			</UFormField>
			<UFormField :label="t('profile.address')" :hint="t('profile.addressHint')">
				<UInput v-model.trim="form.IP" required autocomplete="off" autocapitalize="off" spellcheck="false" class="w-full" size="lg"/>
			</UFormField>
			<div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-3">
				<UFormField :label="t('profile.port')">
					<UInput v-model.trim="form.PORT" inputmode="numeric" class="w-full" size="lg"/>
				</UFormField>
				<UFormField :label="t('profile.type')">
					<USelect v-model="form.type" :items="[{ label: 'FHEMWEB', value: 'fhemweb' }, { label: 'Websocket', value: 'websocket' }]" class="w-full" size="lg"/>
				</UFormField>
			</div>
			<USwitch v-model="form.WSS" :label="t('profile.wss')"/>
			<p v-if="needsWss" class="text-xs leading-relaxed text-warning">{{ t('profile.httpsHint') }}</p>
			<USwitch v-model="form.basicAuth" :label="t('profile.basicAuth')"/>
			<div v-if="form.basicAuth" class="grid grid-cols-2 gap-3">
				<UFormField :label="t('profile.user')"><UInput v-model="form.USER" autocomplete="username" class="w-full" size="lg"/></UFormField>
				<UFormField :label="t('profile.password')"><UInput v-model="form.PASSW" type="password" autocomplete="current-password" class="w-full" size="lg"/></UFormField>
			</div>
		</div>
		<p v-if="typeof test === 'boolean'" class="px-2 text-sm" :class="test ? 'text-primary' : 'text-error'">{{ test ? t('profile.testOk') : t('profile.testFail') }}</p>
		<template #actions>
			<UButton v-if="index !== null" color="error" variant="ghost" size="lg" @click="remove">{{ t('profile.delete') }}</UButton>
			<UButton color="neutral" variant="soft" size="lg" :loading="test === 'running'" :disabled="!form.IP" @click="runTest">{{ t('profile.test') }}</UButton>
			<UButton type="submit" size="lg" :disabled="!form.IP">{{ t('profile.save') }}</UButton>
		</template>
	</Sheet>
</template>
