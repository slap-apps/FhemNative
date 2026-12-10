import { type ConnectionProfile, type ConnectionStatus, type FhemDevice, type Room, FhemClient, parseSharedConfig, writeSharedConfig } from '@org/fhem';

/**
 * The one connection to FHEM, started with the app (app.vue): status for the header, the client for components, and
 * the shared config (rooms kept in a FHEM reading) applied whenever that reading changes. In demo mode the components
 * get a demo client instead, and the real one rests.
 */
export const useFhem = createSharedComposable(() => {
	const settings = useSettings();
	const demo = useDemoMode();
	const { rooms } = useRooms();
	const toast = useToast();
	const { t } = useI18n();
	const { fhemBundle } = useRuntimeConfig().public;

	// served by FHEMWEB itself and nothing set up yet: connect to that FHEM, the browser already holds its login
	const profiles = computed<ConnectionProfile[]>(() => {
		if (settings.profiles.value.length || !fhemBundle) return settings.profiles.value;
		return [{ ...defaultProfile(), IP: location.hostname, PORT: location.port, WSS: location.protocol === 'https:' }];
	});

	// the last messages, for the log export in settings (FHEM's and uncaught errors); in memory only
	const log: string[] = [];
	const note = (level: string, message: string) => {
		log.push(`${new Date().toISOString()} ${level.toUpperCase()} ${message}`);
		if (log.length > 500) log.shift();
	};
	addEventListener('error', (event) => note('error', event.message));
	addEventListener('unhandledrejection', (event) => note('error', String(event.reason?.stack ?? event.reason)));

	const status = ref<ConnectionStatus>('idle');
	const realProfile = ref<ConnectionProfile>();
	const client = new FhemClient({
		profiles: profiles.value,
		onLog(level, message) {
			note(level, message);
			if (!settings.allowToasts.value) return console[level === 'error' ? 'error' : 'info']('[FHEM]', message);
			toast.add({ title: 'FHEM', description: message, color: level === 'error' ? 'error' : level === 'warn' ? 'warning' : level === 'success' ? 'success' : 'neutral' });
		},
	});
	client.onStatus((value) => {
		status.value = value;
		realProfile.value = client.profile;
	});

	// the rooms' components (@org/rooms) talk to FHEM through this client, or the demo's
	let demoClient: FhemClient | undefined;
	watch(demo, (on) => {
		demoClient?.disconnect();
		demoClient = undefined;
		if (on) {
			client.disconnect();
			demoClient = createDemoClient();
			provideConnection(demoClient);
			demoClient.connect();
		} else {
			provideConnection(client);
			client.connect();
		}
	}, { immediate: true });

	watch(profiles, (value) => {
		client.profiles = value;
		if (!demo.value) client.reconnect();
	}, { deep: true });

	// shared config: the rooms from FHEM replace the local ones, now and on every change of the reading
	function applySharedConfig(device: FhemDevice | null) {
		// while editing, the editor's draft wins: it is written back when editing ends
		if (useEditor().editing.value || demo.value) return;
		const { reading } = settings.sharedConfig.value;
		const value = device?.readings[reading]?.Value;
		if (value === undefined) return;
		const config = parseSharedConfig(value);
		if (!config) return toast.add({ title: t('sharedConfig.invalid'), color: 'error' });
		rooms.value = config.rooms;
	}
	watch([status, () => settings.sharedConfig.value], async ([value, shared]) => {
		client.unlisten('shared-config');
		if (value !== 'connected' || !shared.enabled || !shared.device || !shared.reading) return;
		client.listen('shared-config', shared.device, applySharedConfig);
		applySharedConfig(await client.getDevice(shared.device, shared.reading));
	}, { deep: true, immediate: true });

	/**
	 * Writes the rooms into the shared-config reading: after editing, importing a file, or "transfer" in the settings.
	 * False when it isn't on, not connected, or in demo mode (whose rooms are the demo's).
	 */
	const { version } = useRuntimeConfig().public;
	function pushSharedConfig(value: Room[]): boolean {
		if (demo.value || status.value !== 'connected') return false;
		return writeSharedConfig(client, settings.sharedConfig.value, { versionCode: version, rooms: value });
	}

	/** The settings' "test": the four things a shared config needs, in order; a later check only runs when the one before holds. */
	async function testSharedConfig() {
		const { device, reading } = settings.sharedConfig.value;
		const checks: { key: 'connected' | 'device' | 'reading' | 'valid', ok: boolean, rooms?: number }[] = [];
		checks.push({ key: 'connected', ok: status.value === 'connected' && !demo.value });
		if (!checks[0]!.ok) return checks;
		const found = device ? await client.getDevice(device, reading) : null;
		checks.push({ key: 'device', ok: !!found });
		if (!found) return checks;
		const value = found.readings[reading]?.Value;
		checks.push({ key: 'reading', ok: !!reading && value !== undefined });
		if (value === undefined) return checks;
		const config = parseSharedConfig(value);
		checks.push({ key: 'valid', ok: !!config, rooms: config?.rooms.length });
		return checks;
	}

	// what the header shows: the demo's connection in demo mode
	const { status: shown } = useConnection();
	const profile = computed(() => (demo.value ? undefined : realProfile.value));
	return { client, status: shown, profile, log, pushSharedConfig, testSharedConfig };
});
