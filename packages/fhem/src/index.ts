// Talking to FHEM, without any UI framework: shared by the app and the website's docs.
// Field names match the old app's stored profiles, so exported configs import unchanged (MIGRATION.md, compatibility).

export type ConnectionType = 'fhemweb' | 'websocket';

export interface ConnectionProfile {
	IP: string;
	PORT: string;
	WSS: boolean;
	type: ConnectionType;
	basicAuth: boolean;
	USER: string;
	PASSW: string;
}
