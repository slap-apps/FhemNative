<script setup lang="ts">
	// Picks an icon by the name rooms store ('home', 'lightbulb', …): a button showing the icon,
	// a popover with search, topic chips, the icons recently picked on this device and the icons grouped by topic.
	defineProps<{ label?: string }>();
	const value = defineModel<string>({ required: true });
	const { t } = useI18n();
	const open = ref(false);
	const search = ref('');
	const category = ref('all');
	const recent = useLocalStorage<string[]>('fhemnative.recentIcons', []);
	const grid = ref<HTMLElement>();

	const categoryLabel = (key: string) => t(`components.icons.categories.${key}`);
	// searching looks through every topic, by icon and topic name
	watch(search, (text) => { if (text) category.value = 'all'; });

	const sections = computed(() => {
		const query = search.value.trim().toLowerCase();
		const topics = Object.entries(iconCategories)
			.filter(([key]) => category.value === 'all' || key === category.value)
			.map(([key, names]) => {
				const label = categoryLabel(key);
				return { key, label, names: query && !label.toLowerCase().includes(query) ? names.filter((name) => name.includes(query)) : names };
			});
		const recents = recent.value.filter((name) => name in iconNames);
		if (!query && recents.length) topics.unshift({ key: 'recent', label: t('components.icons.recent'), names: recents });
		return topics.filter((section) => section.names.length);
	});

	function pick(name: string) {
		value.value = name;
		recent.value = [name, ...recent.value.filter((other) => other !== name)].slice(0, 8);
		open.value = false;
	}

	// arrow keys move to the icon beside or in the nearest row above/below (across sections); Enter clicks the button
	function move(event: KeyboardEvent) {
		const buttons = [...grid.value?.querySelectorAll<HTMLElement>('button[data-icon]') ?? []];
		const from = buttons.indexOf(document.activeElement as HTMLElement);
		const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[event.key];
		if (!step) return;
		event.preventDefault();
		if (from < 0) return buttons[0]?.focus();
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return buttons[from + step]?.focus();
		const here = buttons[from]!.getBoundingClientRect();
		const rows = buttons.filter((b) => Math.sign(b.getBoundingClientRect().top - here.top) === step);
		const rowTop = step > 0 ? Math.min(...rows.map((b) => b.getBoundingClientRect().top)) : Math.max(...rows.map((b) => b.getBoundingClientRect().top));
		const row = rows.filter((b) => b.getBoundingClientRect().top === rowTop);
		row.sort((a, b) => Math.abs(a.getBoundingClientRect().left - here.left) - Math.abs(b.getBoundingClientRect().left - here.left))[0]?.focus();
	}
	function pickFirst() {
		const first = sections.value[0]?.names[0];
		if (first) pick(first);
	}
</script>

<template>
	<UPopover v-model:open="open">
		<!-- looks like the text fields (app.config.ts) -->
		<button type="button" :aria-label="label" class="flex items-center gap-2 rounded-[18px] bg-default px-4 py-3 text-left text-base/5 text-highlighted outline-none focus-visible:ring-2 focus-visible:ring-primary">
			<UIcon :name="iconName(value)" class="size-5 flex-none"/>
			<span class="min-w-0 flex-1 truncate">{{ value }}</span>
			<UIcon name="i-lucide-chevron-down" class="size-5 flex-none text-dimmed"/>
		</button>
		<template #content>
			<div class="flex max-h-[min(30rem,var(--reka-popover-content-available-height,70dvh))] w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 p-2">
				<UInput
					v-model="search" icon="i-lucide-search" variant="soft" autofocus
					:placeholder="t('components.icons.search')" :aria-label="t('components.icons.search')"
					@keydown.down.prevent="move" @keydown.enter.prevent="pickFirst"/>
				<div role="group" :aria-label="t('components.icons.categoriesLabel')" class="flex flex-wrap gap-1">
					<UButton
						v-for="key in ['all', ...Object.keys(iconCategories)]" :key="key" size="xs"
						:label="key === 'all' ? t('components.icons.all') : categoryLabel(key)"
						:color="category === key ? 'primary' : 'neutral'" :variant="category === key ? 'solid' : 'soft'"
						:aria-pressed="category === key" @click="category = key"/>
				</div>
				<div ref="grid" class="-mx-2 min-h-0 overflow-y-auto px-2" @keydown="move">
					<section v-for="section in sections" :key="section.key" :aria-labelledby="`icons-${section.key}`" class="pb-2">
						<h3 :id="`icons-${section.key}`" class="px-1 pb-1 text-[13px] text-muted">{{ section.label }}</h3>
						<div class="grid grid-cols-8 gap-1">
							<button
								v-for="(name, n) in section.names" :key="name" type="button" data-icon :title="name" :aria-label="name"
								:tabindex="n === 0 ? 0 : -1"
								class="flex aspect-square items-center justify-center rounded-xl outline-none hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary"
								:class="name === value && 'bg-primary/15 text-primary'" @click="pick(name)">
								<UIcon :name="iconName(name)" class="size-5"/>
							</button>
						</div>
					</section>
					<p v-if="!sections.length" class="px-1 py-4 text-center text-sm text-muted">{{ t('components.icons.empty') }}</p>
				</div>
			</div>
		</template>
	</UPopover>
</template>
