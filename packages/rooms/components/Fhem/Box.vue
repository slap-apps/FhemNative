<script setup lang="ts">
	// Box (legacy fhem-box): a background card with an optional headline, own corner radii or a notch (clip-path),
	// a plain or gradient background. Needs nothing from FHEM.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	// as the old getCssGradient: evenly spread stops, left to right; empty stops take the theme
	function gradient(colors: string[]) {
		if (!colors?.length) return 'transparent';
		const stops = colors.map((color, at) => `${color || (at ? 'var(--ui-bg-elevated)' : 'var(--ui-primary)')} ${colors.length > 1 ? (at / (colors.length - 1)) * 100 : 0}%`);
		return `linear-gradient(90deg, ${stops.join(', ')})`;
	}

	const box = computed(() => ({
		background: i.value.gradientBackground ? gradient(i.value.gradientBackgroundColor) : i.value.backgroundColor || 'var(--ui-bg-elevated)',
		borderRadius: corners(i.value),
		clipPath: i.value.customNotch && i.value.notchDefinition ? `polygon(${i.value.notchDefinition})` : undefined,
	}));
	const header = computed(() => ({
		background: i.value.headerColor || undefined,
		fontWeight: i.value.headerStyle.includes('thin') ? 200 : i.value.headerStyle.includes('bold') ? 600 : 500,
		fontStyle: i.value.headerStyle.includes('italic') ? 'italic' : 'normal',
		textAlign: i.value.headerPosition,
	}));
</script>

<template>
	<!-- the old drop shadow becomes the design's flat card with its top edge highlight -->
	<div class="size-full overflow-hidden" :class="i.showShadow && 'dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.055)]'" :style="box">
		<p v-if="i.showHeader" class="truncate px-4 py-3 text-xs text-muted" :style="header">{{ i.headline }}</p>
	</div>
</template>
