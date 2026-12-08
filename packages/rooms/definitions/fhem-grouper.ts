import type { ComponentSettings } from "./_types";

/*
    Group component
*/
export const Settings: ComponentSettings = {
    name: 'Grouper',
	type: 'container',
	dimensions: {minX: 150, minY: 150},
	inputs: {
		data: {
			info: {type: 'string', value: ''}
		}
	}
};