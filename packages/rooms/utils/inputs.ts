import type { FhemComponentSettings } from '@org/fhem';
import { defaultInputs, definitions } from '../definitions';

/**
 * A stored component's inputs with every default filled in: rooms keep only what differs from the definition
 * (the old app's "compressed" config), the components need all of it.
 */
export function resolveInputs(component: FhemComponentSettings): Record<string, any> {
	const settings = definitions[component.name];
	return settings ? { ...defaultInputs(settings), ...component.inputs } : { ...component.inputs };
}

/**
 * The old radius inputs (borderRadius, or the four corners with customBorder) as CSS border-radius. Their default 5
 * stands for the design's 26px: rooms store only values that differ, so 5 almost always means "not set".
 */
export function corners(i: Record<string, any>): string {
	const list = i.customBorder ? [i.borderRadiusTopLeft, i.borderRadiusTopRight, i.borderRadiusBottomRight, i.borderRadiusBottomLeft] : [i.borderRadius];
	return list.map((value) => (Number(value) === 5 ? '26px' : `${Number(value)}px`)).join(' ');
}

/** Compare a reading's value with a configured one, as the old app did: as text, ignoring case. */
export function sameValue(value: unknown, compareTo: unknown): boolean {
	return value !== undefined && value !== null && String(value).toLowerCase() === String(compareTo).toLowerCase();
}
