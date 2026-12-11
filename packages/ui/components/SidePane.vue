<script setup lang="ts">
	// A pane from the right (the component form, the side menu): title and subtitle on top, the content scrolling
	// below, the buttons pinned to the bottom. `as="form"` makes it a form that emits `submit`. Full width on phones.
	// `belowHeader`: starts under the page header and leaves the page usable, so the header's MenuToggle opens and
	// closes it (the side menu); no close button of its own then.
	withDefaults(defineProps<{ title: string; closeLabel: string; subtitle?: string; as?: 'div' | 'form'; belowHeader?: boolean }>(), { subtitle: '', as: 'div' });
	const open = defineModel<boolean>('open', { required: true });
	const emit = defineEmits<{ submit: [] }>();
	useCloseOnBack(open);
</script>

<template>
	<!-- z-70: above everything a room opens (a picker or popup left open while editing) -->
	<USlideover
		v-model:open="open" side="right" :title="title" :description="subtitle" :close="false"
		:modal="!belowHeader" :overlay="!belowHeader" :dismissible="!belowHeader"
		:ui="{
			content: ['z-70 sm:max-w-md bg-elevated ring-0 pb-[env(safe-area-inset-bottom)]', belowHeader ? 'top-[calc(4.5rem+env(safe-area-inset-top))] sm:rounded-tl-4xl shadow-[-10px_0_30px_-12px_rgb(0_0_0/0.45)]' : 'sm:rounded-l-4xl pt-[env(safe-area-inset-top)]'].join(' '),
			overlay: 'z-70 bg-(--ui-bg)/50',
		}">
		<template #content>
			<component :is="as" class="flex h-full min-h-0 flex-col" @submit.prevent="emit('submit')">
				<div class="flex flex-none items-start gap-3 px-6 pt-6 pb-3">
					<div class="min-w-0 flex-1">
						<h2 class="text-[22px] font-medium tracking-tight wrap-break-word">{{ title }}</h2>
						<p v-if="subtitle" class="mt-0.5 text-[13px] text-muted">{{ subtitle }}</p>
					</div>
					<UButton v-if="!belowHeader" icon="i-lucide-x" color="neutral" variant="soft" :aria-label="closeLabel" @click="open = false"/>
				</div>
				<!-- *:shrink-0: blocks with overflow-hidden (the room list) would otherwise shrink to fit instead of scrolling -->
				<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 *:shrink-0">
					<slot/>
				</div>
				<div v-if="$slots.actions" class="flex flex-none items-center justify-end gap-2 border-t border-default px-4 py-3 whitespace-nowrap">
					<slot name="actions"/>
				</div>
			</component>
		</template>
	</USlideover>
</template>
