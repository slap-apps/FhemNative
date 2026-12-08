// FhemNative on Nuxt UI. The colours themselves come from assets/css/theme.css (colour world × mode); these names
// only seed the shade scales Nuxt UI generates (primary-50…950), matching the default world, Glut.
export default defineAppConfig({
	ui: {
		colors: {
			primary: 'orange',
			secondary: 'amber',
			neutral: 'stone',
		},
		switch: {
			slots: {
				// off: a sunken track with an outline, visible on cards (elevated) and in sheets (accented) alike
				base: 'data-[state=unchecked]:bg-muted data-[state=unchecked]:ring-1 data-[state=unchecked]:ring-inset data-[state=unchecked]:ring-(--ui-border-accented)',
			},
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
