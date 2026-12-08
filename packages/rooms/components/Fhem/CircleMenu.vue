<script setup lang="ts">
	// Circle Menu (legacy fhem-circle-menu): a button that fans out the comma-separated `values` (top, left, bottom,
	// right or in a circle); a value sends `set <device> [setReading] <value>`, the one the reading has is marked.
	// Closes on a click outside.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, reading: i.value.reading, need: 'reading' }));
	const current = computed(() => String(fhem.value() ?? ''));
	// commaListToArray of the old utils: spaces dropped
	const items = computed<string[]>(() => (i.value.values ? String(i.value.values).split(' ').join('').split(',') : []));

	const open = ref(false);
	const root = ref<HTMLElement>();
	onClickOutside(root, () => (open.value = false));

	function select(item: string) {
		fhem.set(i.value.setReading ? `${i.value.setReading} ${item}` : item);
	}

	// each item one box further out; the circle as the old one: the box's larger side down-right, turned per item
	function place(n: number) {
		const step = 100 * (n + 1);
		const line: Record<string, string> = { top: `translateY(-${step}%)`, bottom: `translateY(${step}%)`, left: `translateX(-${step}%)`, right: `translateX(${step}%)` };
		const turn = (360 / items.value.length) * n;
		return line[i.value.expandStyle] ?? `rotate(${turn}deg) translate(100cqmax, 100cqmax) rotate(${-turn}deg)`;
	}

	const radius = computed(() => (i.value.customBorder
		? `${i.value.borderRadiusTopLeft}px ${i.value.borderRadiusTopRight}px ${i.value.borderRadiusBottomRight}px ${i.value.borderRadiusBottomLeft}px`
		: `${i.value.borderRadius}px`));
	const colors = computed(() => ({
		borderRadius: radius.value,
		...(i.value.buttonColor && { '--button': i.value.buttonColor }),
		...(i.value.activeColor && { '--active': i.value.activeColor }),
		...(i.value.labelColor && { '--label': i.value.labelColor }),
		...(i.value.iconColorOn && { '--on': i.value.iconColorOn }),
		...(i.value.iconColorOff && { '--off': i.value.iconColorOff }),
	}));
</script>

<template>
	<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
	<div v-else ref="root" class="relative size-full [container-type:size]">
		<!-- the items wait behind the button -->
		<button
			v-for="(item, n) in items" :key="n" type="button"
			class="absolute inset-0 -z-1 flex items-center justify-center overflow-hidden border border-default shadow-md transition-all duration-300 ease-[cubic-bezier(.5,-1,.5,2)]"
			:class="item === current ? 'bg-(--active,var(--ui-primary)) text-(--label,var(--fn-on-primary))' : 'bg-(--button,var(--ui-bg-elevated)) text-(--label,var(--ui-text-highlighted))'"
			:style="{
				...colors,
				transform: open ? place(n) : 'none',
				opacity: open ? 1 : 0,
				pointerEvents: open ? 'auto' : 'none',
				transitionDelay: open ? `${n * 0.04}s` : '0s',
			}"
			:tabindex="open ? 0 : -1" :aria-hidden="!open" :aria-label="item" :aria-pressed="item === current" @click="select(item)">
			<UIcon
				v-if="i.useIcons && i.icons?.[n]" :name="iconName(i.icons[n])" class="size-[85%]"
				:style="i.iconColors?.[n] ? { color: i.iconColors[n] } : undefined"/>
			<span v-else class="w-full truncate text-center text-xl select-none">{{ item }}</span>
		</button>
		<button
			type="button" class="relative flex size-full items-center justify-center overflow-hidden bg-(--button,var(--ui-bg-elevated)) transition-transform active:scale-95"
			:style="colors" :aria-label="i.device" :aria-expanded="open" @click="open = !open">
			<UIcon
				:name="iconName(i.icon)" class="size-[95%] transition-colors"
				:class="open ? 'text-(--on,var(--ui-primary))' : 'text-(--off,var(--ui-text-muted))'"/>
		</button>
	</div>
</template>
