// FhemNative on Nuxt UI. The colours themselves come from assets/css/theme.css (colour world × mode); these names
// only seed the shade scales Nuxt UI generates (primary-50…950), matching the default world, Glut.
function field(floating?: 'content') {
	const roomy = { base: 'px-4 py-3 text-base/5 gap-2', leading: 'ps-4', trailing: 'pe-4' };
	return {
		slots: { base: 'rounded-[18px]', ...(floating && { content: 'z-80' }) },
		variants: {
			variant: { outline: 'bg-default ring-0' },
			size: { lg: roomy, xl: roomy },
		},
		compoundVariants: [
			{ color: 'primary' as const, variant: 'outline' as const, class: 'focus-visible:outline-0 focus-visible:ring-2 focus-visible:ring-primary' },
		],
		defaultVariants: { size: 'lg' as const },
	};
}

export default defineAppConfig({
	ui: {
		colors: {
			primary: 'orange',
			secondary: 'amber',
			neutral: 'stone',
		},
		// off an outlined track with a light knob, on the primary fill with a dark knob. No fill when off, so it reads the
		// same on cards and in sheets.
		switch: {
			slots: {
				base: 'data-[state=unchecked]:bg-transparent data-[state=unchecked]:border-(--ui-text-dimmed) data-[state=checked]:border-transparent',
				thumb: 'shadow-none data-[state=unchecked]:bg-(--ui-text-muted) data-[state=checked]:bg-default',
			},
			defaultVariants: {
				size: 'xl',
			},
			compoundVariants: [
				// 48 × 28 with 3px around the 20px knob: 48 − 2 (border) − 6 (padding) leaves 40, so xl's 20px travel fits
				{ size: 'xl', class: { base: 'w-12 border p-[3px]', container: 'h-7' } },
			],
		},
		// text fields and selects: a filled box on the page colour with soft corners, no outline; focus draws the primary
		// ring. lg and xl look the same, so pages and sheets agree whatever size they ask for.
		input: field(),
		select: field('content'),
		selectMenu: field('content'),
		inputMenu: field('content'),
		textarea: field(),
		// numbers: the same filled field, the value centred between round − and + (UInputNumber's increment/decrement)
		inputNumber: {
			slots: { base: 'rounded-[18px]', increment: 'pe-1.5', decrement: 'ps-1.5' },
			variants: {
				variant: { outline: 'bg-default ring-0' },
				size: { lg: 'px-12 py-3 text-base/5 tabular-nums', xl: 'px-12 py-3 text-base/5 tabular-nums' },
			},
			compoundVariants: [
				{ color: 'primary' as const, variant: 'outline' as const, class: 'focus-visible:outline-0 focus-visible:ring-2 focus-visible:ring-primary' },
			],
			defaultVariants: { size: 'lg' as const },
		},
		// floating content (colour pickers, menus, tooltips) above the side pane (SidePane.vue, z-70) they open from
		popover: { slots: { content: 'z-80' } },
		dropdownMenu: { slots: { content: 'z-80' } },
		contextMenu: { slots: { content: 'z-80' } },
		tooltip: { slots: { content: 'z-80' } },
		button: {
			slots: {
				base: 'rounded-full font-medium',
			},
			compoundVariants: [
				// text on a primary fill: dark on orange and lime (white would not read), per world in theme.css
				{ color: 'primary', variant: 'solid', class: 'text-(--fn-on-primary)' },
			],
		},
	},
});
