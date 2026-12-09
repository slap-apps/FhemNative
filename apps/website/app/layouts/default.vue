<template>
	<div class="flex min-h-dvh flex-col bg-default text-default">
		<SiteHeader/>
		<UMain class="flex-1">
			<slot/>
		</UMain>
		<SiteFooter/>
	</div>
</template>
