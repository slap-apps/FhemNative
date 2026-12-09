<script setup lang="ts">
	// Shown while the demo mode runs, with the way out.
	const demo = useDemoMode();
	const editor = useEditor();
	const { t } = useI18n();
	function leave() {
		editor.cancel();
		demo.value = false;
	}
</script>

<template>
	<div v-if="demo" class="mt-3 flex items-center gap-3 rounded-[26px] bg-elevated py-2 pr-2 pl-5">
		<p class="min-w-0 flex-1 text-sm text-toned"><b class="font-medium text-highlighted">{{ t('demo.title') }}</b> · {{ t('demo.text') }}</p>
		<UButton color="neutral" variant="soft" :label="t('demo.leave')" @click="leave()"/>
	</div>
</template>
