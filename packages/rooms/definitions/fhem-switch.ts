import type { ComponentSettings } from "./_types";

/*
    Switch component
*/
export const Settings: ComponentSettings = {
    name: 'Switch',
	type: 'fhem',
	dimensions: {minX: 100, minY: 45},
	inputs: {
		data: {
			device: {type: 'string', value: ''},
            reading: {type: 'string', value: 'state'},
            setReading: {type: 'string', value: ''},

            getOn: {type: 'string', value: 'on'},
            getOff: {type: 'string', value: 'off'},
            setOn: {type: 'string', value: 'on'},
            setOff: {type: 'string', value: 'off'},

            label: {type: 'string', value: ''},
            info: {type: 'string', value: ''}
		},
        arr_data: {
			style: {items: ['toggle', 'toggle-outline'], value: 'toggle-outline'}
		},
        style: {
            labelColor: '',
			infoColor: '',
			backgroundColorOn: '',
			backgroundColorOff: '',
            knobColorOn: '',
            knobColorOff: ''
		},
        bool: {
            customLabels: false,
            customLabelColors: false
        }
	},
    dependencies: {
        'data.label': {dependOn: ['bool.customLabels'], value: [true]},
        'data.info': {dependOn: ['bool.customLabels'], value: [true]},

        'style.labelColor': {dependOn: ['bool.customLabelColors'], value: [true]},
        'style.infoColor': {dependOn: ['bool.customLabelColors', 'bool.customLabels'], value: [true, true]}
    }
};