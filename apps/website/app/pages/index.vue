<template>
	<main class="grid min-h-dvh place-items-center p-6 text-center">
		<div>
			<h1 class="text-2xl font-semibold">FhemNative</h1>
			<p class="text-muted">{{ $t('home.comingSoon') }}</p>
			<UButton :to="$localePath('/demo')" size="lg" class="mt-6">{{ $t('demo.open') }}</UButton>
		</div>
	</main>
</template>
