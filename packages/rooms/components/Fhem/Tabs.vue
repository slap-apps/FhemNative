<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Tabs: a 45px bar of icon pills at `tabPosition`, one container per tab. The open tab's area is the rest of the
	// box; only that tab's components exist.
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);
	const tab = ref(0);
	const side = computed(() => i.value.tabPosition === 'left' || i.value.tabPosition === 'right');
	const flow: Record<string, string> = { top: 'flex-col', bottom: 'flex-col-reverse', left: 'flex-row', right: 'flex-row-reverse' };
	// per-tab lists fall back to their first entry; empty means theme
	const pick = (list: string[] | undefined, n: number) => list?.[n] || list?.[0] || undefined;

	const radius = computed(() => corners(i.value));
</script>

<template>
	<div class="flex size-full overflow-hidden bg-elevated" :class="flow[i.tabPosition]" :style="{ borderRadius: radius }">
		<div role="tablist" class="flex flex-none gap-1 rounded-full bg-default p-1" :class="side ? 'w-[45px] flex-col' : 'h-[45px]'" :aria-orientation="side ? 'vertical' : 'horizontal'">
			<button
				v-for="(container, n) in containers ?? []" :key="container.containerUID" type="button" role="tab"
				:aria-selected="n === tab" :aria-label="String(n + 1)"
				class="grid min-h-0 min-w-0 flex-1 place-items-center rounded-full transition-colors" :class="n === tab ? 'bg-inverted text-inverted' : 'text-muted'"
				:style="{ background: n === tab ? i.activeTabColor || undefined : pick(i.headerColors, n), color: pick(i.iconColors, n) }"
				@click="tab = n">
				<UIcon :name="iconName(pick(i.icons, n))" class="size-5"/>
			</button>
		</div>
		<!-- a page taller than the box scrolls -->
		<div role="tabpanel" class="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto" :style="{ background: pick(i.backgroundColors, tab) }">
			<RoomCanvas :key="tab" :components="containers?.[tab]?.components ?? []" :container="containers?.[tab]?.containerUID ?? uid"/>
		</div>
	</div>
</template>
