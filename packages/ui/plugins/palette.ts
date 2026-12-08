// The chosen colour world as data-palette on <html>, where assets/css/theme.css picks it up.
export default defineNuxtPlugin(() => {
	const palette = usePalette();
	useHead({ htmlAttrs: { 'data-palette': palette } });
});
