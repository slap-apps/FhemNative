// Field names are the stored format: exported configs and the shared-config reading must keep importing unchanged.

export type ConnectionType = 'fhemweb' | 'websocket';

export interface ConnectionProfile {
	/** what the app shows for this profile (header, settings); the address when empty. Not in the old app */
	name?: string;
	IP: string;
	PORT: string;
	WSS: boolean;
	type: ConnectionType;
	basicAuth: boolean;
	USER: string;
	PASSW: string;
	/** runtime only, never stored: reach FHEMWEB through FhemNative's relay (the app adds this profile last) */
	relay?: boolean;
}

export type ReadingValue = string | number | boolean | null | Record<string, unknown> | unknown[];

export interface Reading {
	Value: ReadingValue;
	Time: string;
}

export interface FhemDevice {
	id: number;
	device: string;
	readings: Record<string, Reading>;
	internals: Record<string, unknown>;
	attributes: Record<string, unknown>;
	/** the set list (`set <device> ?`) by command, with its values; only when FHEM sent it (parseSets) */
	sets?: Record<string, string[]>;
}

export interface ComponentPosition {
	top: string;
	left: string;
	width: string;
	height: string;
	zIndex: number;
}

export interface FhemComponentContainerSettings {
	containerUID: string;
	components: FhemComponentSettings[];
}

/** One component as stored in a room. */
export interface FhemComponentSettings {
	name: string;
	UID: string;
	position: ComponentPosition;
	inputs: Record<string, unknown>;
	customInputs?: Record<string, string>;
	components?: FhemComponentContainerSettings[];
}

export interface Room {
	ID: number;
	UID: string;
	name: string;
	icon: string;
	components: FhemComponentSettings[];
	useRoomAsGroup?: boolean;
	groupRooms?: unknown[];
	groupComponents?: unknown;
	color?: string;
}

/** The rooms as stored in a FHEM reading, shared by every device that uses it. */
export interface SharedConfig {
	versionCode: string;
	rooms: Room[];
}

export interface SharedConfigSettings {
	enabled: boolean;
	device: string;
	reading: string;
}
