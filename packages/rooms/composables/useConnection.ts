import type { ConnectionStatus, FhemClient } from '@org/fhem';

// The FHEM connection the rooms render against. The host decides which: the app its real client (useFhem), the
// website's demo a client on createDemoSocket(). Client-only, like everything that talks to FHEM.
const client = shallowRef<FhemClient>();
const status = ref<ConnectionStatus>('idle');
let stopStatus: (() => void) | undefined;

/** Hands the rooms a client; replaces the one before. */
export function provideConnection(value: FhemClient) {
	stopStatus?.();
	client.value = value;
	status.value = value.status;
	const stop = value.onStatus((next) => (status.value = next));
	stopStatus = () => stop();
}

export function useConnection() {
	return { client, status };
}
