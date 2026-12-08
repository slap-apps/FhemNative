<script setup lang="ts">
	// shortcut: a theme check until the app shell exists (MIGRATION.md, phase 3); replaced by the room view
	const palette = usePalette();
	const colorMode = useColorMode();
</script>

<template>
	<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4">
		<header class="flex h-18 items-center gap-3 pl-1">
			<LogoMark class="size-8 flex-none text-primary"/>
			<div class="min-w-0 flex-1">
				<p class="flex items-center gap-1.5 text-xs text-muted"><i class="size-1.5 rounded-full bg-primary"/>FhemNative</p>
				<p class="text-[17px] font-medium">{{ $t('home.comingSoon') }}</p>
			</div>
		</header>

		<div class="flex flex-col gap-4 rounded-[26px] bg-elevated p-4">
			<p class="flex justify-between text-xs text-muted"><span>Farbwelt</span><span>{{ palette }}</span></p>
			<div class="flex flex-wrap gap-2">
				<UButton v-for="p in palettes" :key="p" :color="p === palette ? 'primary' : 'neutral'" :variant="p === palette ? 'solid' : 'soft'" @click="palette = p">{{ p }}</UButton>
			</div>
			<div class="flex gap-2">
				<UButton :variant="colorMode.preference === 'dark' ? 'solid' : 'soft'" color="neutral" @click="colorMode.preference = 'dark'">Dunkel</UButton>
				<UButton :variant="colorMode.preference === 'light' ? 'solid' : 'soft'" color="neutral" @click="colorMode.preference = 'light'">Hell</UButton>
			</div>
			<p class="text-sm text-toned">Heizung <em class="text-primary not-italic">heizt</em> · <span class="text-secondary">ist 20,8°</span></p>
			<USwitch :model-value="true" label="Bearbeiten erlauben"/>
		</div>
	</main>
</template>
