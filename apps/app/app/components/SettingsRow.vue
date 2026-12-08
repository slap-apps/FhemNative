<script setup lang="ts">
	// One row of a settings group, as in Smart-Sprinkler: title and hint on the left, the control (switch, chip, toggle)
	// on the right. With `@click` the whole row is a button.
	defineProps<{ title: string, hint?: string }>();
	const attrs = useAttrs();
</script>

<template>
	<component
		:is="attrs.onClick ? 'button' : 'div'" :type="attrs.onClick ? 'button' : undefined"
		class="flex w-full items-center justify-between gap-4 py-3 pr-3 pl-5 text-left not-first:border-t not-first:border-default">
		<span class="min-w-0">
			<b class="block text-[15px] font-medium">{{ title }}</b>
			<span v-if="hint" class="block text-xs text-muted">{{ hint }}</span>
		</span>
		<slot/>
	</component>
</template>
