<script setup lang="ts">
	import type { FhemDevice } from '@org/fhem';
	import { defaultInputs, definitions } from '../../definitions';

	// For a new component the catalogue, then its settings; for a placed one its settings. The form holds the flat
	// inputs (defaults filled in): a live preview on top, then the sections of formSections (utils/componentForm.ts),
	// hiding inputs whose dependencies aren't met; corners have their own pane (CornerEditor). The editor stores only
	// what differs from the defaults.
	const editor = useEditor();
	const { t, te } = useI18n();

	const panel = computed(() => editor.panels.component);
	const open = computed({
		get: () => panel.value !== null,
		set: (value) => { if (!value) editor.panels.component = null; },
	});

	const name = ref<string | null>(null);
	const form = ref<Record<string, any>>({});
	// folding per section (back to the defaults each time the form opens) and the corners' own pane
	const unfolded = ref<Record<string, boolean>>({});
	const cornersOpen = ref(false);
	const settings = computed(() => (name.value ? definitions[name.value] : undefined));
	const defaults = computed(() => (settings.value ? defaultInputs(settings.value) : {}));
	// plain copies: the inputs come from the reactive draft and the definitions, which the form must not change
	const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

	watch(panel, (value) => {
		unfolded.value = {};
		cornersOpen.value = false;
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

	/** the inputs that apply now, in the definition's order; corners go to CornerEditor */
	const entries = computed(() => Object.entries(settings.value?.inputs ?? {})
		.flatMap(([group, list]) => Object.entries(list ?? {}).map(([key, entry]) => ({ group, key, entry: entry as any })))
		.filter(({ group, key }) => !cornerKeys.includes(key) && (isLocalImage(key) ? form.value.useLocalImage : inputShown(settings.value!, group, key, form.value))));
	const sectionOf = (group: string, key: string) => sectionOverrides[key] ?? formSections.find((f) => (f.groups as readonly string[]).includes(group))!.key;
	const hasCorners = computed(() => 'borderRadius' in defaults.value);
	const sections = computed(() => formSections
		.map((s) => ({ ...s, entries: entries.value.filter((e) => sectionOf(e.group, e.key) === s.key), corners: s.key === 'look' && hasCorners.value }))
		.filter((s) => s.entries.length || s.corners));
	const isOpen = (s: { key: string, open: boolean }) => unfolded.value[s.key] ?? s.open;

	// the component's size on screen (corner preview, live preview); a new one gets its minimum, at least 240 × 80
	const size = computed(() => {
		const rect = panel.value?.mode === 'edit' ? document.querySelector(`[data-uid="${CSS.escape(panel.value.uid)}"]`)?.getBoundingClientRect() : undefined;
		if (rect?.width && rect.height) return { width: rect.width, height: rect.height };
		const min = settings.value?.dimensions ?? { minX: 240, minY: 80 };
		return { width: Math.max(240, min.minX), height: Math.max(80, min.minY) };
	});
	const cornerText = computed(() => {
		const px = (v: unknown) => (Number(v) === 5 ? 26 : Number(v) || 0);
		if (!form.value.customBorder) return `${px(form.value.borderRadius)} px`;
		return ['borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomRight', 'borderRadiusBottomLeft'].map((k) => px(form.value[k])).join(' · ');
	});

	// the live preview: the form's inputs on the component as it is (a container keeps its pages), scaled into the pane
	// fits the card's inner width (useElementSize measures inside the padding) and at most 220px high, 120px on phones
	const previewCard = useTemplateRef<HTMLElement>('previewCard');
	const { width: cardWidth } = useElementSize(previewCard);
	const phone = useMediaQuery('(max-width: 639px)');
	const previewScale = computed(() => Math.min(1, Math.max(40, cardWidth.value) / size.value.width, (phone.value ? 120 : 220) / size.value.height));
	const preview = computed(() => {
		const found = panel.value?.mode === 'edit' ? findComponent(editor.rooms.value, panel.value.uid) : null;
		return {
			UID: 'preview', name: name.value!, inputs: form.value,
			position: { top: '0%', left: '0%', width: '100%', height: '100%', zIndex: 1 },
			...(found?.component.components && { components: found.component.components }),
		};
	});

	// Image: imageUrl is the uploaded picture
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
		// stored as a CSS url() around the data URL
		form.value.imageUrl = `url(${data})`;
	}

	// the chosen device as FHEM knows it, for the suggestions of the inputs in deviceFields (EditorDeviceInput); asked
	// once typing pauses, only for valid FHEM names (a devspec like ".*" would fetch and subscribe every device)
	const { client, status } = useConnection();
	const device = shallowRef<FhemDevice | null>(null);
	let deviceTimer: ReturnType<typeof setTimeout> | undefined;
	watch([() => form.value.device as string | undefined, status], ([dev, now]) => {
		clearTimeout(deviceTimer);
		if (device.value?.device !== dev) device.value = null;
		if (!dev || !/^[\w.]+$/.test(dev) || now !== 'connected') return;
		deviceTimer = setTimeout(async () => {
			const found = await client.value?.getDevice(dev);
			if (form.value.device === dev) device.value = found ?? null;
		}, 300);
	}, { immediate: true });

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
	<!-- a pane from the right, so the room stays in view -->
	<SidePane
		v-model:open="open" as="form" :close-label="t('components.form.cancel')"
		:title="panel?.mode === 'edit' ? t('components.form.edit') : t('components.form.new')"
		:subtitle="name ? text(`${componentTextKey(name)}.NAME`, name) : undefined"
		@submit="save">
		<div v-if="!settings && panel?.mode === 'new'" class="flex flex-col gap-4">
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

		<div v-else class="flex flex-col gap-4">
			<!-- the live preview: inert, so nothing in it sends to FHEM -->
			<div class="sticky -top-px z-10 -mx-4 bg-elevated px-4 pt-px pb-1">
				<div ref="previewCard" class="grid min-h-24 place-items-center rounded-[22px] bg-default p-5 sm:min-h-36" :aria-label="t('components.form.preview')" role="img">
					<div class="relative overflow-hidden" :style="{ width: `${size.width * previewScale}px`, height: `${size.height * previewScale}px` }">
						<div inert class="absolute top-0 left-0 origin-top-left" :style="{ width: `${size.width}px`, height: `${size.height}px`, transform: `scale(${previewScale})` }">
							<EditorPreview :component="preview"/>
						</div>
					</div>
				</div>
			</div>
			<p class="px-2 text-xs leading-relaxed text-muted">
				{{ text(`${componentTextKey(name!)}.INFO`) }}
				<span class="whitespace-nowrap">· {{ t(`components.GENERAL.TYPES.${settings.type}`) }}</span>
			</p>
			<section v-for="s in sections" :key="s.key">
				<button
					type="button" class="flex w-full items-center justify-between gap-2 px-2 text-[13px] text-muted"
					:aria-expanded="isOpen(s)" @click="unfolded[s.key] = !isOpen(s)">
					{{ t(`components.form.sections.${s.key}`) }}
					<UIcon name="i-lucide-chevron-down" class="size-4 transition-transform" :class="isOpen(s) && 'rotate-180'"/>
				</button>
				<div v-if="isOpen(s)" class="mt-2 flex flex-col gap-4 rounded-[22px] bg-accented p-4">
					<!-- the corners: one row, edited in their own pane -->
					<button
						v-if="s.corners" type="button" class="flex items-center justify-between gap-3 rounded-[18px] bg-default px-4 py-3 text-left"
						@click="cornersOpen = true">
						<span class="min-w-0">
							<b class="block text-sm font-medium">{{ t('components.form.corner.title') }}</b>
							<span class="block text-xs text-muted tabular-nums">{{ cornerText }}</span>
						</span>
						<UIcon name="i-lucide-chevron-right" class="size-5 flex-none text-muted"/>
					</button>
					<template v-for="{ group, key, entry } in s.entries" :key="key">
						<USwitch v-if="group === 'bool'" v-model="form[key]" :label="label(group, key)" :description="info(group, key)"/>

						<UFormField v-else-if="isLocalImage(key)" :label="label(group, key)">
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

						<UFormField v-else :label="label(group, key)" :description="info(group, key)">
							<UInputNumber
								v-if="group === 'data' && typeof defaults[key] === 'number'" v-model="form[key]"
								v-bind="numberInput(key, defaults[key] as number)" decrement-icon="i-lucide-minus" increment-icon="i-lucide-plus"
								:increment="{ color: 'neutral', variant: 'soft', size: 'sm', class: 'rounded-full' }" :decrement="{ color: 'neutral', variant: 'soft', size: 'sm', class: 'rounded-full' }"
								class="w-full"/>
							<EditorDeviceInput
								v-else-if="group === 'data' && deviceFields[key]" v-model="form[key]" :kind="deviceFields[key]" :device="device"
								:reading="form.reading" :set-reading="key === 'setReading' ? '' : form.setReading"/>
							<UInput v-else-if="group === 'data'" v-model="form[key]" autocapitalize="off" spellcheck="false" class="w-full"/>
							<USelect v-else-if="group === 'arr_data'" v-model="form[key]" :items="choices(key, entry.items)" class="w-full"/>
							<EditorIconSelect v-else-if="group === 'icon'" v-model="form[key]" :label="label(group, key)" class="w-full"/>
							<EditorColorField v-else-if="group === 'style'" v-model="form[key]" :label="label(group, key)"/>

							<!-- lists: arr_icon, arr_style, arr_style_grad -->
							<div v-else class="flex flex-col gap-2">
								<div v-if="group === 'arr_style_grad'" class="h-3 rounded-full" :style="{ background: gradient(form[key]) }"/>
								<div v-for="(_, n) in form[key]" :key="n" class="flex items-center gap-2">
									<EditorIconSelect v-if="group === 'arr_icon'" v-model="form[key][n]" :label="`${label(group, key)} ${Number(n) + 1}`" class="min-w-0 flex-1"/>
									<EditorColorField v-else v-model="form[key][n]" :label="`${label(group, key)} ${Number(n) + 1}`" class="min-w-0 flex-1"/>
									<UButton
										color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="t('components.form.removeEntry')"
										:disabled="form[key].length <= (group === 'arr_style_grad' ? 2 : 1)" @click="form[key].splice(n, 1)"/>
								</div>
								<UButton
									color="neutral" variant="soft" icon="i-lucide-plus" class="self-start"
									@click="form[key].push(group === 'arr_icon' ? form[key].at(-1) ?? 'add-circle' : '')">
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
	</SidePane>
	<!-- the corners' own pane, over the form -->
	<SidePane v-if="settings" v-model:open="cornersOpen" :title="t('components.form.corner.title')" :subtitle="cornerText" :close-label="t('components.form.corner.done')">
		<EditorCornerEditor v-model="form"/>
		<template #actions>
			<UButton size="lg" @click="cornersOpen = false">{{ t('components.form.corner.done') }}</UButton>
		</template>
	</SidePane>
</template>
