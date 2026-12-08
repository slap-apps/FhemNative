<script setup lang="ts">
	import type { FhemComponentSettings } from '@org/fhem';
	import type { Component } from 'vue';

	// One stored component: placed where the room says (percent of the room or container, as the old app stored it),
	// its inputs completed with the definition's defaults, drawn by the file named like it ('Color Picker' →
	// ColorPicker.vue), loaded when first needed.
	const props = defineProps<{ component: FhemComponentSettings }>();

	const view = computed(() => viewFor(props.component.name));
	const inputs = computed(() => resolveInputs(props.component));
	const place = computed(() => {
		const { top, left, width, height, zIndex } = props.component.position;
		return { top, left, width, height, zIndex };
	});
</script>

<script lang="ts">
	const files = import.meta.glob<Component>(['./*.vue', '!./Component.vue', '!./State.vue'], { import: 'default' });
	const views = new Map<string, Component | null>();
	function viewFor(name: string): Component | null {
		if (!views.has(name)) {
			const load = files[`./${name.replace(/\s+/g, '')}.vue`];
			views.set(name, load ? defineAsyncComponent(load) : null);
		}
		return views.get(name)!;
	}
</script>

<template>
	<div class="absolute" :style="place" :data-component="component.name">
		<component :is="view" v-if="view" :uid="component.UID" :inputs="inputs" :containers="component.components"/>
		<FhemState v-else state="unknown" :label="component.name"/>
	</div>
</template>
