<script setup lang="ts" generic="T extends string | number">
	// Smart-Sprinkler's language switch for any few options: the primary pill slides to the chosen one.
	const props = defineProps<{ options: { value: T, label: string }[] }>();
	const model = defineModel<T>({ required: true });
	const at = computed(() => Math.max(0, props.options.findIndex((o) => o.value === model.value)));
</script>

<template>
	<span class="relative grid flex-none auto-cols-fr grid-flow-col rounded-full bg-default p-1 text-xs font-medium" role="radiogroup">
		<i
			class="absolute inset-y-1 left-1 rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]"
			:style="{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${at * 100}%)` }"/>
		<button
			v-for="o in options" :key="o.value" type="button" role="radio" :aria-checked="o.value === model"
			class="relative min-w-11 px-2.5 py-2 text-center transition-colors duration-300" :class="o.value === model ? 'text-(--fn-on-primary)' : 'text-muted'"
			@click="model = o.value">
			{{ o.label }}
		</button>
	</span>
</template>
