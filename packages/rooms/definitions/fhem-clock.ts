import type { ComponentSettings } from "./_types";

/*
    Clock component
*/
export const Settings: ComponentSettings = {
    name: 'Clock',
	type: 'style',
	dimensions: {minX: 60, minY: 60},
	inputs: {
		data: {
			info: {type: 'string', value: ''}
		},
		arr_data: {
			style: {items: ['digital', 'analog'], value: 'digital'},
			digitalStyle: {items: ['standard', 'alarm'], value: 'standard'},
			format: {items: ['HH:mm:ss', 'HH:mm'], value: 'HH:mm:ss'}
		},
		style: {
			color: '',
			hourColor: '',
            minuteColor: '',
            secondColor: ''
		},
		bool: {
			showTicks: true
		}
	},
	dependencies: {
		'bool.showTicks': {dependOn: ['arr_data.style'], value: ['analog']},
		'arr_data.digitalStyle': {dependOn: ['arr_data.style'], value: ['digital']}
	}
};