<script setup lang="ts">
	// One row's piece of the subway map (componentReference.ts, referenceMap): the lines passing through, a station where
	// a line stops or starts, and a capsule where several stop (an interchange). Stations sit at `anchor` px, the
	// middle of the row's first text line.
	const props = defineProps<{ lines: ReferenceLine[], row: number, tracks: number, anchor?: number }>();
	const y = computed(() => props.anchor ?? 28);
	const x = (track: number) => 9 + track * 14;
	const here = computed(() => props.lines.filter((l) => l.from <= props.row && props.row <= l.to));
	const stations = computed(() => here.value.filter((l) => l.start === props.row || l.stops.includes(props.row)));
	const capsule = computed(() => {
		if (stations.value.length < 2) return null;
		const xs = stations.value.map((l) => x(l.track));
		return { left: Math.min(...xs) - 7, width: Math.max(...xs) - Math.min(...xs) + 14 };
	});
</script>

<template>
	<div class="relative flex-none" :style="{ width: `${x(tracks) + 4}px` }" aria-hidden="true">
		<i
			v-for="line in here" :key="line.id" class="absolute w-1 -translate-x-1/2"
			:style="{ left: `${x(line.track)}px`, background: line.color, top: line.from === row ? `${y}px` : '0', bottom: line.to === row ? `calc(100% - ${y}px)` : '0' }"/>
		<i
			v-if="capsule" class="absolute h-3.5 -translate-y-1/2 rounded-full border-2 border-(--ui-text-highlighted) bg-elevated"
			:style="{ left: `${capsule.left}px`, width: `${capsule.width}px`, top: `${y}px` }"/>
		<i
			v-for="line in stations" :key="`s-${line.id}`" class="absolute -translate-1/2 rounded-full"
			:class="line.start === row ? 'size-3.5 border-[3px] bg-elevated' : 'size-2.5 border-2 bg-white'"
			:style="{ left: `${x(line.track)}px`, top: `${y}px`, borderColor: line.color }"/>
	</div>
</template>
