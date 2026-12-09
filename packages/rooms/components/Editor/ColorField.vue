<script setup lang="ts">
	// A component colour as rooms store it: '' is the theme's own colour for that spot, else any CSS colour (hex, rgba,
	// 'transparent', …). The text takes any of them; the swatch opens the theme's colours first (stored as
	// `var(--ui-…)`, so the room follows the colour world and mode), then a picker (hex) and a fixed palette.
	defineProps<{ label?: string }>();
	const value = defineModel<string>({ required: true });
	const { t } = useI18n();

	const theme = [
		{ value: 'var(--ui-primary)', key: 'primary' },
		{ value: 'var(--ui-secondary)', key: 'secondary' },
		{ value: 'var(--ui-text-highlighted)', key: 'text' },
		{ value: 'var(--ui-text-muted)', key: 'muted' },
		{ value: 'var(--ui-bg-elevated)', key: 'surface' },
		{ value: 'var(--ui-success)', key: 'success' },
		{ value: 'var(--ui-warning)', key: 'warning' },
		{ value: 'var(--ui-error)', key: 'error' },
		{ value: 'var(--ui-info)', key: 'info' },
	];
	const palette = ['#fbfbfb', '#86d993', '#fb0a2a', '#02adea', '#00405d', '#ffcc33', '#ff6138', '#ff0000', '#fcd20b', '#e47911', '#a4c639', '#7fbb00', '#0060a3', '#1d8dd5', '#003366', '#005cff', '#97b538', '#0d0d0c', '#272727', '#2ec6ff', '#434e5d', '#58677c', '#14a9d5', '#2994b3', '#a2a4ab', '#2d3436', '#d3d3d3', '#ff0909', '#f3481a', '#faba2c', '#232524', '#00bcf2', '#ddd', '#fff', '#000', 'transparent'];
	const hex = computed(() => /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value.value));
	const valid = computed(() => !value.value || import.meta.server || CSS.supports('color', value.value));
	const isCurrent = (c: string) => c.toLowerCase() === value.value.toLowerCase();

	// the picker emits a default colour on its own when its value is cleared (theme colour): only take what was picked in it
	const picking = ref(false);
	// a swatch: the picker then shows another value (or none) and must not answer with its own
	function choose(color: string) {
		picking.value = false;
		value.value = color;
	}
	function fromPicker(next: string | undefined) {
		if (picking.value && next) value.value = next;
	}
</script>

<template>
	<UInput v-model.trim="value" :placeholder="t('components.form.themeColor')" :aria-label="label" :color="valid ? 'primary' : 'error'" :highlight="!valid" autocapitalize="off" spellcheck="false" class="w-full">
		<template #leading>
			<UPopover @update:open="picking = false">
				<button type="button" :aria-label="t('components.form.colorValue')" class="size-5 rounded-full ring-1 ring-(--ui-border-accented)" :style="{ background: value && valid ? value : 'var(--ui-primary)' }"/>
				<template #content>
					<div class="flex w-64 flex-col gap-3 p-3">
						<div class="self-center" @pointerdown="picking = true" @keydown="picking = true">
							<UColorPicker :model-value="hex ? value : undefined" @update:model-value="fromPicker"/>
						</div>
						<div class="grid grid-cols-9 gap-1.5" role="group" :aria-label="t('components.form.oldColors')">
							<button
								v-for="c in palette" :key="c" type="button" :title="c" :aria-label="c" :aria-pressed="isCurrent(c)"
								class="aspect-square rounded-full ring-1 ring-(--ui-border-accented)" :class="isCurrent(c) && 'outline-2 outline-offset-2 outline-(--ui-primary)'"
								:style="{ background: c === 'transparent' ? 'repeating-conic-gradient(var(--ui-border-accented) 0 25%, transparent 0 50%) 0 0 / 8px 8px' : c }"
								@click="choose(c)"/>
						</div>
						<!-- the theme's colours last, under their own heading; "automatic" ('') first -->
						<div class="border-t border-default pt-2.5">
							<p class="mb-2 text-xs text-muted">{{ t('components.form.themeColors') }}</p>
							<div class="grid grid-cols-10 gap-1" role="group" :aria-label="t('components.form.themeColors')">
								<button
									type="button" :title="t('components.form.themeColor')" :aria-label="t('components.form.themeColor')" :aria-pressed="!value"
									class="grid aspect-square place-items-center rounded-full bg-elevated ring-1 ring-(--ui-border-accented)"
									:class="!value && 'outline-2 outline-offset-2 outline-(--ui-primary)'" @click="choose('')">
									<UIcon name="i-lucide-palette" class="size-3"/>
								</button>
								<button
									v-for="c in theme" :key="c.key" type="button" :title="t(`components.form.theme.${c.key}`)" :aria-label="t(`components.form.theme.${c.key}`)"
									:aria-pressed="isCurrent(c.value)" class="aspect-square rounded-full ring-1 ring-(--ui-border-accented)"
									:class="isCurrent(c.value) && 'outline-2 outline-offset-2 outline-(--ui-primary)'" :style="{ background: c.value }" @click="choose(c.value)"/>
							</div>
						</div>
					</div>
				</template>
			</UPopover>
		</template>
	</UInput>
</template>
