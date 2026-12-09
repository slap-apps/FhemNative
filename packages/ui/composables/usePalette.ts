// The colour world (assets/css/theme.css), kept per device like the colour mode.
export const palettes = ['glut', 'limette', 'polar', 'aurora'] as const;
export type Palette = (typeof palettes)[number];

export function usePalette() {
	return useLocalStorage<Palette>('fhemnative.palette', 'glut');
}
