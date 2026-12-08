<script setup lang="ts">
	// A component colour as rooms store it: '' is the theme's colour, else any CSS colour (old rooms: hex, rgba,
	// 'transparent'). The text takes any of them; the swatch opens a picker (hex) and the old app's colours.
	defineProps<{ label?: string }>();
	const value = defineModel<string>({ required: true });
	const { t } = useI18n();

	// legacy app-config ComponentColors, without the duplicates
	const palette = ['#fbfbfb', '#86d993', '#fb0a2a', '#02adea', '#00405d', '#ffcc33', '#ff6138', '#ff0000', '#fcd20b', '#e47911', '#a4c639', '#7fbb00', '#0060a3', '#1d8dd5', '#003366', '#005cff', '#97b538', '#0d0d0c', '#272727', '#2ec6ff', '#434e5d', '#58677c', '#14a9d5', '#2994b3', '#a2a4ab', '#2d3436', '#d3d3d3', '#ff0909', '#f3481a', '#faba2c', '#232524', '#00bcf2', '#ddd', '#fff', '#000', 'transparent'];
	const hex = computed(() => /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value.value));
	const valid = computed(() => !value.value || import.meta.server || CSS.supports('color', value.value));
</script>

<template>
	<UInput v-model.trim="value" :placeholder="t('components.form.themeColor')" :aria-label="label" :color="valid ? 'primary' : 'error'" :highlight="!valid" autocapitalize="off" spellcheck="false" class="w-full">
		<template #leading>
			<UPopover>
				<button type="button" :aria-label="t('components.form.colorValue')" class="size-5 rounded-full ring-1 ring-(--ui-border-accented)" :style="{ background: value && valid ? value : 'var(--ui-primary)' }"/>
				<template #content>
					<div class="flex w-64 flex-col gap-3 p-3">
						<UColorPicker :model-value="hex ? value : undefined" class="self-center" @update:model-value="value = $event ?? ''"/>
						<div class="grid grid-cols-9 gap-1.5">
							<button
								v-for="c in palette" :key="c" type="button" :title="c" :aria-label="c"
								class="aspect-square rounded-full ring-1 ring-(--ui-border-accented)" :class="c === value && 'ring-2 ring-(--ui-primary)'"
								:style="{ background: c === 'transparent' ? 'repeating-conic-gradient(var(--ui-border-accented) 0 25%, transparent 0 50%) 0 0 / 8px 8px' : c }"
								@click="value = c"/>
						</div>
						<UButton color="neutral" variant="soft" icon="i-lucide-palette" block @click="value = ''">{{ t('components.form.themeColor') }}</UButton>
					</div>
				</template>
			</UPopover>
		</template>
	</UInput>
</template>
