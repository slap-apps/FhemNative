import type { ComponentSettings } from "./_types";

/*
    Select component
*/
export const Settings: ComponentSettings = {
    name: 'Select',
	type: 'fhem',
	dimensions: {minX: 80, minY: 30},
	inputs: {
		data: {
			device: {type: 'string', value: ''},
            reading: {type: 'string', value: 'state'},
            setReading: {type: 'string', value: ''},

            options: {type: 'string', value: ''},
            seperator: {type: 'string', value: ','},

            items: {type: 'string', value: ''},
            alias: {type: 'string', value: ''},
            placehoder: {type: 'string', value: ''}
		},
        style: {
            selectColor: '',
            selectActiveColor: '',
            labelColor: '',
            iconColor: ''
		},
	}
};