import type { InjectionKey } from 'vue';

/** Set by the settings form's live preview: components below render as outside editing (no frames, handles, grid). */
export const previewKey = Symbol('component preview') as InjectionKey<boolean>;
