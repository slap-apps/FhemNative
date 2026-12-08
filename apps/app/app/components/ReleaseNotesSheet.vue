<script setup lang="ts">
	const open = defineModel<boolean>('open', { required: true });
	const { version, points } = useReleaseNotes();
	const { t } = useI18n();
</script>

<template>
	<Sheet v-model:open="open" :title="t('release.title', { version })">
		<ul class="flex flex-col gap-2.5 rounded-[22px] bg-accented p-5 text-[15px] leading-relaxed">
			<li v-for="point in points" :key="point" class="flex gap-3"><i class="mt-2.5 size-1.5 flex-none rounded-full bg-primary"/>{{ point }}</li>
		</ul>
		<template #actions>
			<UButton size="lg" @click="open = false">{{ t('release.ok') }}</UButton>
		</template>
	</Sheet>
</template>
