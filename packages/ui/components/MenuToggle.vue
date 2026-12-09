<script setup lang="ts">
	// Menu button: four dots that turn a quarter on hover and, while open, slide together into an ✕.
	defineProps<{ label: string }>();
	const open = defineModel<boolean>('open', { required: true });
</script>

<template>
	<button
		type="button" class="menu-toggle relative size-9 flex-none cursor-pointer rounded-full bg-elevated" :class="{ open }"
		:aria-label="label" :aria-expanded="open" @click="open = !open">
		<span v-for="d in ['a', 'b', 'c', 'd']" :key="d" class="dot bg-(--ui-text)" :class="d"/>
	</button>
</template>

<style scoped>
	.menu-toggle { transition: transform .2s ease; }
	.menu-toggle:hover:not(.open) { transform: rotate(45deg); }
	.dot {
		position: absolute;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		transition: transform .35s cubic-bezier(0.22, 1, 0.36, 1), border-radius .35s;
	}
	.dot.a, .dot.c { left: 10px; }
	.dot.b, .dot.d { right: 10px; }
	.dot.a, .dot.b { top: 10px; }
	.dot.c, .dot.d { bottom: 10px; }
	/* the corner dots already sit on the diagonals: slide them in and stretch them into the arms of an ✕ */
	.open .dot { border-radius: 1px; }
	.open .dot.a { transform: translate(4px, 4px) rotate(45deg) scale(3, .5); }
	.open .dot.d { transform: translate(-4px, -4px) rotate(45deg) scale(3, .5); }
	.open .dot.b { transform: translate(-4px, 4px) rotate(-45deg) scale(3, .5); }
	.open .dot.c { transform: translate(4px, -4px) rotate(-45deg) scale(3, .5); }
	@media (prefers-reduced-motion: reduce) {
		.menu-toggle, .dot { transition: none; }
	}
</style>
