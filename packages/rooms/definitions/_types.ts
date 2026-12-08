// The old app's component definitions (legacy/libs/types/src/lib/components/settings.type.ts): the files next to this
// one are its _settings, copied as they were. They give every input's default, the minimum size, and (for the editor)
// the input groups and when an input applies.

export type TextStyle = 'normal' | 'thin' | 'italic' | 'bold' | 'thin-italic' | 'bold-italic';
export type TextPosition = 'left' | 'right' | 'center';
export type TextPositionVertical = 'top' | 'bottom' | 'center';

export interface ComponentDependency {
	dependOn: string[];
	value: Array<boolean | string | string[]>;
}

export interface ComponentSettings {
	readonly name: string;
	readonly type: 'fhem' | 'style' | 'container';
	readonly dimensions: { minX: number; minY: number };
	inputs: {
		data: Record<string, any>;
		bool?: Record<string, any>;
		arr_data?: Record<string, any>;
		icon?: Record<string, any>;
		style?: Record<string, any>;
		arr_icon?: Record<string, any>;
		arr_style?: Record<string, any>;
		arr_style_grad?: Record<string, any>;
	};
	customInputs?: Record<string, string>;
	dependencies?: Record<string, ComponentDependency>;
}
