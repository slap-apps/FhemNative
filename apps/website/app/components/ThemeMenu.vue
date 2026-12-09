<script setup lang="ts">
	// The theme in the header (from a laptop's width on; phones have it in the mobile menu).
	const { t } = useI18n();
</script>

<template>
	<!-- a box of its own for the host's classes (the popover renders none) -->
	<span class="contents">
		<!-- on the elevated surface, like the app's settings: the pill's track is the page colour -->
		<UPopover :content="{ align: 'end', sideOffset: 8 }" :ui="{ content: 'rounded-[22px] bg-elevated ring-0 shadow-xl' }">
			<UButton icon="i-lucide-palette" color="neutral" variant="ghost" :aria-label="t('theme.title')"/>
			<template #content>
				<ThemeControls class="w-60 p-4"/>
			</template>
		</UPopover>
	</span>
</template>
