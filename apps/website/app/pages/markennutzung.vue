<script setup lang="ts">
	// The trademark notice of the FHEM licence agreement (in German on both languages, as agreed).
	const { t } = useI18n();
	useSeoMeta({ title: () => t('footer.trademark') });
</script>

<template>
	<PageContainer>
		<div class="mx-auto max-w-2xl py-12">
			<h1 class="text-3xl font-semibold tracking-tight">Hinweis zur Markennutzung</h1>
			<TrademarkNotice class="mt-6 text-base"/>
		</div>
	</PageContainer>
</template>
