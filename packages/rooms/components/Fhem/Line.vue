<script setup lang="ts">
	// Line (legacy fhem-line): a straight line through the middle of the box, or with curvePercentage a corner curve
	// drawn by two borders. Needs nothing from FHEM.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const style = computed(() => {
		const { height, rotation, curvePercentage } = i.value;
		const stroke = `${height}px solid currentColor`;
		const curved = curvePercentage !== 0;
		return i.value.orientation === 'horizontal'
			? { top: '50%', left: 0, width: '100%', height: curved ? '100%' : `${height}px`, transform: `translate3d(0, -50%, 0) rotate(${rotation}deg)`, ...(curved ? { borderLeft: stroke, borderTop: stroke, borderTopLeftRadius: `${curvePercentage}%` } : { background: 'currentColor' }) }
			: { left: '50%', top: 0, height: '100%', width: curved ? '100%' : `${height}px`, transform: `translate3d(-50%, 0, 0) rotate(${rotation}deg)`, ...(curved ? { borderRight: stroke, borderBottom: stroke, borderBottomRightRadius: `${curvePercentage}%` } : { background: 'currentColor' }) };
	});
</script>

<template>
	<div class="relative size-full overflow-hidden" :class="!i.color && 'text-(--ui-border-accented)'" :style="{ color: i.color || undefined }">
		<div class="absolute" :style="style"/>
	</div>
</template>
