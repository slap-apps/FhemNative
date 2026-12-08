// Talking to FHEM, without any UI framework: used by the app (MIGRATION.md, phase 1).
export * from './types';
export { parseValue, parseReadings, fhemTime } from './values';
export { protocols, type FhemMessage, type Protocol } from './protocol';
export {
	FhemClient,
	testConnection,
	defaultTimings,
	type FhemClientOptions,
	type ConnectionStatus,
	type DeviceHandler,
	type LogLevel,
	type SocketFactory,
	type SocketLike,
} from './client';
export { parseSharedConfig, writeSharedConfig } from './shared-config';
export { createDemoSocket, demoProfile } from './demo';
export { createExport, exportFileName, parseExport, type ExportFile } from './export';
