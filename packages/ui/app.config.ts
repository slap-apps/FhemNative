// FhemNative on Nuxt UI. The colours themselves come from assets/css/theme.css (colour world × mode); these names
// only seed the shade scales Nuxt UI generates (primary-50…950), matching the default world, Glut.
export default defineAppConfig({
	ui: {
		colors: {
			primary: 'orange',
			secondary: 'amber',
			neutral: 'stone',
		},
		// as in the design and Smart-Sprinkler's zone cards: off an outlined track with a light knob, on the primary fill
		// with a dark knob. No fill when off, so it reads the same on cards and in sheets.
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
		button: {
			slots: {
				// pills, as in the design and Smart-Sprinkler
				base: 'rounded-full font-medium',
			},
			compoundVariants: [
				// text on a primary fill: dark on orange and lime (white would not read), per world in theme.css
				{ color: 'primary', variant: 'solid', class: 'text-(--fn-on-primary)' },
			],
		},
	},
});
