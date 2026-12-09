<script setup lang="ts">
	import type { FhemComponentContainerSettings } from '@org/fhem';

	// Swiper: one page per container on a UCarousel (Embla), so pages follow touch, mouse drags and trackpad swipes
	// alike; dots for the pages, which can be clicked. Each page is the box below the 40px header. With `usePageIndexReading` the device's reading picks the page. While editing, the pages still swipe
	// until the swiper is selected; then a drag moves it (the dots still switch pages).
	const props = defineProps<{ uid: string, inputs: Record<string, any>, containers?: FhemComponentContainerSettings[] }>();
	const i = computed(() => props.inputs);
	const pages = computed(() => props.containers ?? []);
	const vertical = computed(() => i.value.orientation === 'vertical');
	const editor = useEditor();
	const held = computed(() => editor.editing.value && editor.selection.value.includes(props.uid));

	const fhem = useFhemDevice(props.uid, () => (i.value.usePageIndexReading ? { device: i.value.device, reading: i.value.pageIndexReading, need: 'device' } : null));

	const carousel = useTemplateRef<{ emblaApi: { scrollTo: (index: number) => void } | undefined }>('carousel');
	watch(() => Number.parseInt(String(fhem.value())), (index) => {
		if (index >= 0 && index < pages.value.length) carousel.value?.emblaApi?.scrollTo(index);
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
		<UCarousel
			ref="carousel" v-slot="{ item }" :items="pages" :orientation="vertical ? 'vertical' : 'horizontal'"
			:dots="i.showPager && pages.length > 1" :watch-drag="!held" wheel-gestures class="min-h-0 flex-1"
			:ui="{
				root: 'size-full',
				viewport: 'size-full',
				container: vertical ? 'size-full mt-0' : 'size-full ms-0',
				item: 'size-full basis-full ps-0 pt-0',
				dots: vertical ? 'inset-x-auto right-2.5 bottom-auto top-1/2 -translate-y-1/2 flex-col gap-1.5' : 'bottom-2.5 gap-1.5',
				dot: 'size-1.5 bg-(--off,var(--ui-border-accented)) data-[state=active]:bg-(--on,var(--ui-primary))',
			}">
			<!-- a page taller than the box scrolls (not in a vertical swiper, whose pages move up and down) -->
			<div class="size-full" :class="!vertical && 'overflow-x-hidden overflow-y-auto'" :style="{ background: i.backgroundColor || undefined }">
				<RoomCanvas :components="item.components" :container="item.containerUID"/>
			</div>
		</UCarousel>
	</div>
</template>
