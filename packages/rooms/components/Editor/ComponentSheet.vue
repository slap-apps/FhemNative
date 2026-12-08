<script setup lang="ts">
	import { defaultInputs, definitions } from '../../definitions';

	// The old "create/edit component" dialogs: for a new component the catalogue (old categories), then its settings;
	// for a placed one its settings. The form holds the flat inputs (defaults filled in) and is shown by the
	// definition's groups, hiding inputs whose dependencies aren't met; the editor stores only what differs.
	const editor = useEditor();
	const { t, te } = useI18n();

	const panel = computed(() => editor.panels.component);
	const open = computed({
		get: () => panel.value !== null,
		set: (value) => { if (!value) editor.panels.component = null; },
	});

	const name = ref<string | null>(null);
	const form = ref<Record<string, any>>({});
	const settings = computed(() => (name.value ? definitions[name.value] : undefined));
	const defaults = computed(() => (settings.value ? defaultInputs(settings.value) : {}));
	// plain copies: the inputs come from the reactive draft and the definitions, which the form must not change
	const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

	watch(panel, (value) => {
		if (value?.mode === 'edit') {
			const found = findComponent(editor.rooms.value, value.uid);
			name.value = found?.component.name ?? null;
			form.value = found ? copy(resolveInputs(found.component)) : {};
		} else {
			name.value = null;
		}
	}, { immediate: true });

	function pick(picked: string) {
		name.value = picked;
		form.value = copy(defaultInputs(definitions[picked]!));
	}

	const text = (path: string, fallback = '') => (te(path) ? t(path) : fallback);
	const label = (group: string, key: string) => text(`${componentTextKey(name.value!)}.INPUTS.${group}.${key}.name`, key);
	const info = (group: string, key: string) => text(`${componentTextKey(name.value!)}.INPUTS.${group}.${key}.info`);

	/** the definition's groups in its order, each with the inputs that apply now */
	const sections = computed(() => Object.entries(settings.value?.inputs ?? {})
		.map(([group, entries]) => ({
			group,
			entries: Object.entries(entries ?? {})
				.filter(([key]) => isLocalImage(key) ? form.value.useLocalImage : inputShown(settings.value!, group, key, form.value))
				.map(([key, entry]) => ({ key, entry })),
		}))
		.filter((s) => s.entries.length));

	// Image: imageUrl is the uploaded picture (always hidden in the old form, which uploaded from the component)
	const isLocalImage = (key: string) => name.value === 'Image' && key === 'imageUrl';
	const imageTooLarge = ref(false);
	async function upload(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (!file) return;
		imageTooLarge.value = file.size > 1024 * 1024;
		const data = await new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(file);
		});
		// stored as the old app did: a CSS url() around the data URL
		form.value.imageUrl = `url(${data})`;
	}

	// arr_data: the choices, plus a stored value the definition doesn't know any more
	const choices = (key: string, items: string[]) => (items.includes(form.value[key]) ? items : [form.value[key], ...items]);
	const gradient = (colors: string[]) => `linear-gradient(to right, ${colors.map((c) => c || 'var(--ui-primary)').join(', ')})`;

	function save() {
		if (!settings.value || !panel.value) return;
		const inputs = { ...form.value };
		// number inputs stay numbers; an emptied one goes back to its default
		for (const [key, value] of Object.entries(defaults.value)) {
			if (typeof value === 'number') inputs[key] = inputs[key] === '' || !Number.isFinite(Number(inputs[key])) ? value : Number(inputs[key]);
		}
		if (panel.value.mode === 'new') editor.addComponent(settings.value.name, inputs, panel.value.container, newComponentSize(settings.value, panel.value.container));
		else editor.updateComponent(panel.value.uid, inputs);
		open.value = false;
	}
</script>

<template>
	<Sheet
		v-model:open="open" as="form"
		:title="panel?.mode === 'edit' ? t('components.form.edit') : t('components.form.new')"
		:subtitle="name ? text(`${componentTextKey(name)}.NAME`, name) : undefined"
		@submit="save">
		<!-- the catalogue -->
		<div v-if="!settings && panel?.mode === 'new'" class="flex max-h-[min(65vh,40rem)] flex-col gap-4 overflow-y-auto">
			<section v-for="(names, category) in componentCategories" :key="category">
				<h3 class="px-2 text-[13px] text-muted">{{ t(`components.categories.${category}`) }}</h3>
				<div class="mt-2 overflow-hidden rounded-[22px] bg-accented">
					<button
						v-for="n in names" :key="n" type="button"
						class="flex w-full flex-col gap-0.5 px-4 py-3 text-left not-first:border-t not-first:border-default hover:bg-(--ui-bg-elevated)/50"
						@click="pick(n)">
						<span class="text-[15px] font-medium">{{ text(`${componentTextKey(n)}.NAME`, n) }}</span>
						<span class="text-xs leading-relaxed text-muted">{{ text(`${componentTextKey(n)}.INFO`) }}</span>
					</button>
				</div>
			</section>
		</div>

		<p v-else-if="!settings" class="px-2 text-sm text-muted">{{ t('components.form.notFound') }}</p>

		<!-- the settings -->
		<div v-else class="flex max-h-[min(65vh,40rem)] flex-col gap-4 overflow-y-auto">
			<p class="px-2 text-xs leading-relaxed text-muted">
				{{ text(`${componentTextKey(name!)}.INFO`) }}
				<span class="whitespace-nowrap">· {{ t(`components.GENERAL.TYPES.${settings.type}`) }}</span>
			</p>
			<section v-for="s in sections" :key="s.group">
				<h3 class="px-2 text-[13px] text-muted">{{ t(`components.GENERAL.SETTINGS.${s.group}`) }}</h3>
				<div class="mt-2 flex flex-col gap-4 rounded-[22px] bg-accented p-4">
					<template v-for="{ key, entry } in s.entries" :key="key">
						<USwitch v-if="s.group === 'bool'" v-model="form[key]" :label="label(s.group, key)" :description="info(s.group, key)"/>

						<UFormField v-else-if="isLocalImage(key)" :label="label(s.group, key)">
							<div class="flex items-center gap-3">
								<div v-if="form.imageUrl" class="size-14 flex-none rounded-xl bg-default bg-contain bg-center bg-no-repeat" :style="{ backgroundImage: form.imageUrl }"/>
								<label class="cursor-pointer">
									<UButton as="span" color="neutral" variant="soft" icon="i-lucide-upload">{{ t('components.form.uploadImage') }}</UButton>
									<input type="file" accept="image/gif,image/jpeg,image/png,image/webp,image/svg+xml" class="sr-only" @change="upload">
								</label>
								<UButton v-if="form.imageUrl" color="error" variant="ghost" icon="i-lucide-trash-2" :aria-label="t('components.form.removeImage')" @click="form.imageUrl = ''"/>
							</div>
							<p v-if="imageTooLarge" class="mt-1.5 text-xs text-warning">{{ t('components.form.imageTooLarge') }}</p>
						</UFormField>

						<UFormField v-else :label="label(s.group, key)" :description="info(s.group, key)">
							<UInput
								v-if="s.group === 'data'" v-model="form[key]" :type="typeof defaults[key] === 'number' ? 'number' : 'text'"
								autocapitalize="off" spellcheck="false" class="w-full"/>
							<USelect v-else-if="s.group === 'arr_data'" v-model="form[key]" :items="choices(key, entry.items)" class="w-full"/>
							<EditorIconSelect v-else-if="s.group === 'icon'" v-model="form[key]" :label="label(s.group, key)" class="w-full"/>
							<EditorColorField v-else-if="s.group === 'style'" v-model="form[key]" :label="label(s.group, key)"/>

							<!-- lists: arr_icon, arr_style, arr_style_grad -->
							<div v-else class="flex flex-col gap-2">
								<div v-if="s.group === 'arr_style_grad'" class="h-3 rounded-full" :style="{ background: gradient(form[key]) }"/>
								<div v-for="(_, n) in form[key]" :key="n" class="flex items-center gap-2">
									<EditorIconSelect v-if="s.group === 'arr_icon'" v-model="form[key][n]" :label="`${label(s.group, key)} ${Number(n) + 1}`" class="min-w-0 flex-1"/>
									<EditorColorField v-else v-model="form[key][n]" :label="`${label(s.group, key)} ${Number(n) + 1}`" class="min-w-0 flex-1"/>
									<UButton
										color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="t('components.form.removeEntry')"
										:disabled="form[key].length <= (s.group === 'arr_style_grad' ? 2 : 1)" @click="form[key].splice(n, 1)"/>
								</div>
								<UButton
									color="neutral" variant="soft" icon="i-lucide-plus" class="self-start"
									@click="form[key].push(s.group === 'arr_icon' ? form[key].at(-1) ?? 'add-circle' : '')">
									{{ t('components.form.addEntry') }}
								</UButton>
							</div>
						</UFormField>
					</template>
				</div>
			</section>
		</div>

		<template #actions>
			<UButton v-if="settings && panel?.mode === 'new'" color="neutral" variant="ghost" size="lg" @click="name = null">{{ t('components.form.back') }}</UButton>
			<UButton color="neutral" variant="soft" size="lg" @click="open = false">{{ t('components.form.cancel') }}</UButton>
			<UButton v-if="settings" type="submit" size="lg">{{ panel?.mode === 'new' ? t('components.form.add') : t('components.form.save') }}</UButton>
		</template>
	</Sheet>
</template>
