<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Swiper (legacy fhem-swiper): one page per container, swiped with CSS scroll snap, dots for the pages. Each page is
	// the box below the 40px header, as in the old one. With `usePageIndexReading` the device's reading picks the page.
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);
	const pages = computed(() => props.containers ?? []);
	const vertical = computed(() => i.value.orientation === 'vertical');

	const fhem = useFhemDevice(props.uid, () => (i.value.usePageIndexReading ? { device: i.value.device, reading: i.value.pageIndexReading, need: 'device' } : null));

	const scroller = useTemplateRef<HTMLElement>('scroller');
	const page = ref(0);
	function onScroll() {
		const el = scroller.value!;
		page.value = Math.round(vertical.value ? el.scrollTop / el.clientHeight : el.scrollLeft / el.clientWidth);
	}
	watch(() => Number.parseInt(String(fhem.value())), (index) => {
		const el = scroller.value;
		if (!el || !(index >= 0 && index < pages.value.length)) return;
		el.scrollTo(vertical.value ? { top: index * el.clientHeight, behavior: 'smooth' } : { left: index * el.clientWidth, behavior: 'smooth' });
	}, { flush: 'post' });

	const header = computed(() => ({
		background: i.value.headerColor || undefined,
		textAlign: i.value.headerPosition,
		fontWeight: i.value.headerStyle.startsWith('thin') ? 100 : i.value.headerStyle.startsWith('bold') ? 600 : 400,
		fontStyle: i.value.headerStyle.includes('italic') ? 'italic' : 'normal',
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div
		v-else class="flex size-full flex-col overflow-hidden bg-elevated"
		:style="{ borderRadius: corners(i), '--on': i.pagerOnColor || undefined, '--off': i.pagerOffColor || undefined }">
		<p v-if="i.showHeader" class="h-10 flex-none truncate px-4 text-xs leading-10 text-muted" :style="header">{{ i.headline }}</p>
		<div class="relative min-h-0 flex-1">
			<div
				ref="scroller" class="flex size-full snap-mandatory overscroll-contain [scrollbar-width:none]"
				:class="vertical ? 'snap-y flex-col overflow-y-auto' : 'snap-x overflow-x-auto'" @scroll.passive="onScroll">
				<div v-for="container in pages" :key="container.containerUID" class="size-full flex-none snap-start snap-always" :style="{ background: i.backgroundColor || undefined }">
					<RoomCanvas :components="container.components" :container="container.containerUID"/>
				</div>
			</div>
			<div
				v-if="i.showPager && pages.length > 1" aria-hidden="true" class="pointer-events-none absolute flex gap-1.5"
				:class="vertical ? 'top-1/2 right-2.5 -translate-y-1/2 flex-col' : 'bottom-2.5 left-1/2 -translate-x-1/2'">
				<span v-for="(_, n) in pages" :key="n" class="size-1.5 rounded-full transition-colors" :class="n === page ? 'bg-(--on,var(--ui-primary))' : 'bg-(--off,var(--ui-border-accented))'"/>
			</div>
		</div>
	</div>
</template>
