<script setup lang="ts">
	// Picks one of the old app's icons by the name rooms store ('home', 'lightbulb', …): a button showing the icon,
	// a searchable grid in a popover.
	defineProps<{ label?: string }>();
	const value = defineModel<string>({ required: true });
	const open = ref(false);
	const search = ref('');
	const shown = computed(() => Object.keys(iconNames).filter((name) => name.includes(search.value.trim().toLowerCase())));
	function pick(name: string) {
		value.value = name;
		open.value = false;
	}
</script>

<template>
	<UPopover v-model:open="open">
		<UButton color="neutral" variant="soft" :aria-label="label" class="justify-start gap-2">
			<UIcon :name="iconName(value)" class="size-5"/>
			<span class="truncate">{{ value }}</span>
		</UButton>
		<template #content>
			<div class="flex w-72 flex-col gap-2 p-2">
				<UInput v-model="search" icon="i-lucide-search" autofocus :aria-label="label"/>
				<div class="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto">
					<button
						v-for="name in shown" :key="name" type="button" :title="name" :aria-label="name"
						class="flex aspect-square items-center justify-center rounded-xl hover:bg-elevated"
						:class="name === value && 'bg-primary/15 text-primary'" @click="pick(name)">
						<UIcon :name="iconName(name)" class="size-5"/>
					</button>
				</div>
			</div>
		</template>
	</UPopover>
</template>
