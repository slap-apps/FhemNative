<script setup lang="ts">
	// Button Menu (legacy/libs/fhem-components/src/lib/fhem-button-menu): opens another room. Needs nothing from FHEM;
	// the host decides what switching rooms means (useRoomNavigation).
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);
	const goToRoom = useRoomNavigation();

	// the old app found the target by its name, and that is what rooms store in `room`
	const open = () => goToRoom(i.value.room);

	// the room's own corners; the old default (5) means the design's rounding
	const radius = computed(() => (i.value.customBorder
		? [i.value.borderRadiusTopLeft, i.value.borderRadiusTopRight, i.value.borderRadiusBottomRight, i.value.borderRadiusBottomLeft].map((r) => `${r}px`).join(' ')
		: Number(i.value.borderRadius) !== 5 ? `${i.value.borderRadius}px` : undefined));
	const size = computed(() => (i.value.iconOnly ? {} : { width: `${i.value.iconSize}px`, height: `${i.value.iconSize}px` }));
</script>

<template>
	<button
		type="button" :aria-label="i.iconOnly || !i.label ? i.room : undefined"
		class="flex size-full items-center justify-between gap-2 overflow-hidden rounded-[26px] bg-elevated px-3 text-left transition-colors [container-type:size] active:bg-accented"
		:style="{ borderRadius: radius, backgroundColor: i.buttonColor || undefined }" @click="open">
		<span v-if="!i.iconOnly" class="truncate text-[15px] font-medium text-highlighted" :style="{ color: i.labelColor || undefined }">{{ i.label }}</span>
		<UIcon
			:name="iconName(i.icon)" class="text-toned" :class="i.iconOnly ? 'mx-auto size-[60cqmin]' : 'ml-auto flex-none'"
			:style="{ ...size, color: i.iconColor || undefined }"/>
	</button>
</template>
