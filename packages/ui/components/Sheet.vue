<script setup lang="ts">
	// Every bottom sheet: a rounded box floating above the screen's bottom edge, the grip, a
	// centred title and subtitle, then the content and its buttons. `as="form"` makes the content a form that emits
	// `submit`. Title and subtitle also name the sheet for screen readers.
	withDefaults(defineProps<{ title: string; subtitle?: string; as?: 'div' | 'form' }>(), { subtitle: '', as: 'div' });
	const open = defineModel<boolean>('open', { required: true });
	const emit = defineEmits<{ submit: [] }>();
	useCloseOnBack(open);
</script>

<template>
	<UDrawer
		v-model:open="open" inset :title="title" :description="subtitle" :handle="false"
		:ui="{ content: 'inset-x-2.5 sm:inset-x-6 mx-auto max-w-lg mb-[max(0.625rem,env(safe-area-inset-bottom))] rounded-[40px] bg-elevated ring-0 p-2 pb-5 flex flex-col max-h-[calc(100dvh-2rem-max(0.625rem,env(safe-area-inset-bottom))-max(0.625rem,env(safe-area-inset-top)))]', overlay: 'bg-(--ui-bg)/80' }">
		<template #content>
			<!-- at most the screen's height, with the gap at the bottom (bottom-4 and the margin) on top too: the title stays,
			     the content below scrolls (15 rooms didn't fit), clipped with the boxes' rounding instead of a sharp edge -->

			<div class="relative flex-none px-5 pt-6 pb-1 text-center">
				<span class="absolute top-2.5 left-1/2 h-1 w-9.5 -translate-x-1/2 rounded-full bg-accented"/>
				<h2 class="text-[22px] font-medium tracking-tight wrap-break-word">{{ title }}</h2>
				<p v-if="subtitle" class="mt-1 text-[13px] text-muted">{{ subtitle }}</p>
			</div>
			<component :is="as" class="mt-3 flex min-h-0 w-[calc(100%-0.75rem)] max-w-md flex-col gap-3 self-center overflow-y-auto overscroll-contain rounded-[22px] *:shrink-0" @submit.prevent="emit('submit')">
				<slot/>
				<div v-if="$slots.actions" class="mt-1 flex items-center justify-end gap-2 whitespace-nowrap">
					<slot name="actions"/>
				</div>
			</component>
		</template>
	</UDrawer>
</template>
