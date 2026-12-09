<script setup lang="ts">
	// The app's themes on the website: the mode (dark/light) and the colour world, kept per device like in the app. The
	// demo phone follows them too. In the header's popover (ThemeMenu) with names, and `compact` in one row in the
	// mobile menu (MobileMenu): the worlds as dots, the mode as sun/moon, the host's controls (default slot) after them.
	defineProps<{ compact?: boolean }>();
	const { t } = useI18n();
	const palette = usePalette();
	const colorMode = useColorMode();
</script>

<template>
	<!-- one row at every width: the worlds as dots, the mode as one round button -->
	<div v-if="compact" class="flex items-center gap-1.5">
		<div class="flex flex-1 items-center" role="group" :aria-label="t('theme.palette')">
			<button
				v-for="p in palettes" :key="p" type="button" :data-palette="p" :aria-pressed="p === palette" :aria-label="t(`theme.palettes.${p}`)"
				class="grid size-9 place-items-center rounded-full" @click="palette = p">
				<i class="size-5 rounded-full bg-(--fn-acc-d)" :class="p === palette && 'ring-2 ring-(--ui-text-highlighted) ring-offset-2 ring-offset-(--ui-bg-elevated)'"/>
			</button>
		</div>
		<UButton
			:icon="colorMode.value === 'light' ? 'i-lucide-sun' : 'i-lucide-moon'" color="neutral" variant="soft" class="size-9 justify-center bg-default"
			:aria-label="colorMode.value === 'light' ? t('theme.dark') : t('theme.light')" @click="colorMode.preference = colorMode.value === 'light' ? 'dark' : 'light'"/>
		<slot/>
	</div>
	<div v-else class="flex flex-col gap-4">
		<div class="flex flex-wrap gap-x-6 gap-y-4">
			<div class="flex flex-col gap-2">
				<p class="text-[13px] text-muted">{{ t('theme.mode') }}</p>
				<PillToggle v-model="colorMode.preference" class="self-start" :options="[{ value: 'dark', label: t('theme.dark') }, { value: 'light', label: t('theme.light') }]"/>
			</div>
			<slot/>
		</div>
		<div class="flex flex-col gap-2">
			<p class="text-[13px] text-muted">{{ t('theme.palette') }}</p>
			<div class="grid grid-cols-2 gap-1.5">
				<button
					v-for="p in palettes" :key="p" type="button" :data-palette="p" :aria-pressed="p === palette"
					class="flex items-center gap-2 rounded-full px-2.5 py-1.5 text-sm transition-colors hover:bg-accented"
					:class="p === palette && 'bg-accented font-medium'" @click="palette = p">
					<i class="size-4 flex-none rounded-full bg-(--fn-acc-d)"/>{{ t(`theme.palettes.${p}`) }}
				</button>
			</div>
		</div>
	</div>
</template>
