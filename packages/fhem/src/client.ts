import { type FhemMessage, protocols } from './protocol';
import type { ConnectionProfile, FhemDevice, ReadingValue } from './types';
import { fhemTime } from './values';

/** The part of the browser's WebSocket the client uses, so tests and the demo can stand in for FHEM. */
export interface SocketLike {
	send(data: string): void;
	close(): void;
	onopen: ((event: unknown) => void) | null;
	onmessage: ((event: { data: unknown }) => void) | null;
	onclose: ((event: unknown) => void) | null;
	onerror: ((event: unknown) => void) | null;
}

/** `profile`: the profile being connected, so a factory can pick another transport (the relay) for some */
export type SocketFactory = (url: string, protocol?: string, profile?: ConnectionProfile) => SocketLike;

// WebSocket types its handlers with MessageEvent/CloseEvent, which are wider than SocketLike's; at runtime it is one
const browserSocket: SocketFactory = (url, protocol) =>
	(protocol ? new WebSocket(url, protocol) : new WebSocket(url)) as unknown as SocketLike;

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';
export type LogLevel = 'info' | 'success' | 'warn' | 'error';
export type DeviceHandler = (device: FhemDevice) => void;

export const defaultTimings = {
	/** for the socket to open */
	connect: 5_000,
	/** between two tries */
	retry: 2_000,
	/** tries before the longer pause */
	maxTries: 10,
	/** the longer pause */
	pause: 5_000,
	/** device requests within this window go out as one */
	batch: 50,
	/** for FHEM to answer a device request */
	request: 5_000,
	/** for FHEM to answer a device listing (listDevices), which can be large */
	list: 15_000,
};

export interface FhemClientOptions {
	/** tried in order; after a failure the next one, round and round */
	profiles: ConnectionProfile[];
	socket?: SocketFactory;
	timings?: Partial<typeof defaultTimings>;
	/** connection and FHEM messages, for toasts or the log */
	onLog?: (level: LogLevel, message: string) => void;
}

/** A semicolon separates FHEM commands; doubled it is a plain semicolon in a value. */
function escapeValue(value: unknown): string {
	return String(value).replaceAll(';', ';;');
}

/**
 * One connection to FHEM: connects with the first profile that works, keeps reconnecting, fetches devices and
 * passes on their changes. Framework-free; the app wraps it for Vue.
 */
export class FhemClient {
	profiles: ConnectionProfile[];
	status: ConnectionStatus = 'idle';
	/** devices fetched so far, by name; cleared on every disconnect */
	readonly devices = new Map<string, FhemDevice>();

	private readonly timings: typeof defaultTimings;
	private readonly createSocket: SocketFactory;
	private readonly log: NonNullable<FhemClientOptions['onLog']>;

	private socket: SocketLike | null = null;
	private profileIndex = 0;
	private tries = 0;
	private stopped = true;
	private openTimer?: ReturnType<typeof setTimeout>;
	private retryTimer?: ReturnType<typeof setTimeout>;

	private readonly statusListeners = new Set<(status: ConnectionStatus) => void>();
	private readonly listeners = new Map<string, { device: string; handler: DeviceHandler }>();
	private readonly subscribed = new Set<string>();

	// device requests: waiting callers, names not sent yet, and requests sent by their device spec
	private readonly waiters = new Map<string, Array<(device: FhemDevice | null) => void>>();
	private readonly queue = new Set<string>();
	private readonly inflight = new Map<string, { names: string[]; timer: ReturnType<typeof setTimeout> }>();
	private batchTimer?: ReturnType<typeof setTimeout>;
	// evaluate(): callers waiting for their answer, by the answer's tag
	private readonly answers = new Map<string, (text: string | null) => void>();
	private asked = 0;
	// device listings (listDevices) by device spec: what arrived so far and who waits for it
	private readonly listings = new Map<string, { devices: FhemDevice[]; promise: Promise<FhemDevice[]>; resolve: (devices: FhemDevice[]) => void; timer: ReturnType<typeof setTimeout> }>();

	constructor(options: FhemClientOptions) {
		this.profiles = options.profiles;
		this.createSocket = options.socket ?? browserSocket;
		this.timings = { ...defaultTimings, ...options.timings };
		this.log = options.onLog ?? (() => undefined);
	}

	get profile(): ConnectionProfile | undefined {
		return this.profiles[this.profileIndex];
	}

	onStatus(listener: (status: ConnectionStatus) => void): () => void {
		this.statusListeners.add(listener);
		return () => this.statusListeners.delete(listener);
	}

	/** Starts connecting, if there is a profile with an address and no connection yet. */
	connect(): void {
		if (this.socket || !this.profiles.some((profile) => profile.IP)) return;
		this.stopped = false;
		clearTimeout(this.retryTimer);
		this.open();
	}

	/** Closes the connection and stops reconnecting; pending device requests get null. */
	disconnect(): void {
		this.stopped = true;
		clearTimeout(this.retryTimer);
		this.drop();
		this.queue.clear();
		for (const name of [...this.waiters.keys()]) this.resolve(name, null);
		this.setStatus('idle');
	}

	/** Starts over from the first profile, e.g. after the profiles changed. */
	reconnect(): void {
		this.disconnect();
		this.profileIndex = 0;
		this.tries = 0;
		this.connect();
	}

	/**
	 * The device with its readings: from what was fetched already, otherwise asked from FHEM (requests within 50 ms
	 * go out together). `null` when FHEM doesn't know the device or doesn't answer in time. A reading that is
	 * asked for but missing makes the device be fetched again; the device is returned with or without it.
	 */
	getDevice(name: string, reading = ''): Promise<FhemDevice | null> {
		const known = this.devices.get(name);
		if (known && (!reading.trim() || reading in known.readings)) {
			this.subscribe(name);
			return Promise.resolve(known);
		}
		return new Promise((resolve) => {
			this.waiters.set(name, [...(this.waiters.get(name) ?? []), resolve]);
			this.queue.add(name);
			this.batchTimer ??= setTimeout(() => this.flush(), this.timings.batch);
		});
	}

	/**
	 * Every device matching `devspec` with internals (TYPE, STATE), attributes (room, alias), readings and set list, for
	 * browsing: not kept in `devices` and not subscribed. [] when not connected; what arrived so far when the
	 * connection drops or FHEM takes longer than `timings.list`.
	 */
	listDevices(devspec = '.*'): Promise<FhemDevice[]> {
		const profile = this.profile;
		if (this.status !== 'connected' || !profile) return Promise.resolve([]);
		const running = this.listings.get(devspec);
		if (running) return running.promise;
		let resolve!: (devices: FhemDevice[]) => void;
		const promise = new Promise<FhemDevice[]>((r) => (resolve = r));
		const timer = setTimeout(() => this.endListing(devspec), this.timings.list);
		this.listings.set(devspec, { devices: [], promise, resolve, timer });
		this.send(protocols[profile.type].list(devspec));
		return promise;
	}

	/** Calls `handler` on every change of `device`. One handler per `id` (a component's UID): listening again replaces it. */
	listen(id: string, device: string, handler: DeviceHandler): () => void {
		this.listeners.set(id, { device, handler });
		return () => this.unlisten(id);
	}

	unlisten(id: string): void {
		this.listeners.delete(id);
	}

	set(device: string, value: unknown): boolean {
		return this.command(`set ${device} ${escapeValue(value)}`);
	}

	setReading(device: string, reading: string, value: unknown): boolean {
		return this.command(`setReading ${device} ${reading} ${escapeValue(value)}`);
	}

	/**
	 * A Perl expression's value from FHEM (as `{ … }` in FHEMWEB), for setting things up: e.g. `fhem(q{get x key}, 1)`.
	 * null when not connected, not FHEMWEB, or no answer within `timeout`. The answer is tagged, so it can't be
	 * mixed up with other output; semicolons are doubled (FHEM splits command chains at single ones).
	 */
	evaluate(perl: string, timeout = this.timings.request): Promise<string | null> {
		if (this.status !== 'connected' || this.profile?.type !== 'fhemweb') return Promise.resolve(null);
		const tag = `fnanswer${++this.asked}`;
		return new Promise((resolve) => {
			const timer = setTimeout(() => this.answer(tag, null), timeout);
			this.answers.set(tag, (text) => {
				clearTimeout(timer);
				resolve(text);
			});
			if (!this.send(`{ "${tag}:" . (${perl.replaceAll(';', ';;')}) }`)) this.answer(tag, null);
		});
	}

	private answer(tag: string, text: string | null): void {
		const done = this.answers.get(tag);
		this.answers.delete(tag);
		done?.(text);
	}

	/** A raw FHEM command, sent as it is (`;` chains commands). False when not connected. */
	command(command: string): boolean {
		const profile = this.profile;
		if (!profile) return false;
		return this.send(protocols[profile.type].command(command));
	}

	private setStatus(status: ConnectionStatus): void {
		if (this.status === status) return;
		this.status = status;
		for (const listener of this.statusListeners) listener(status);
	}

	private send(data: string): boolean {
		if (!this.socket || this.status !== 'connected') {
			this.log('warn', 'Not connected to FHEM, command not sent');
			return false;
		}
		this.socket.send(data);
		return true;
	}

	private open(): void {
		const profile = this.profile;
		if (!profile) return;
		const protocol = protocols[profile.type];
		this.setStatus('connecting');
		this.log('info', `Connecting with profile ${this.profileIndex + 1}, try ${this.tries + 1}`);

		let socket: SocketLike;
		try {
			socket = this.createSocket(protocol.url(profile), protocol.subprotocol, profile);
		} catch (error) {
			// an address the browser rejects outright, e.g. ws:// from an https page
			this.log('error', `Profile ${this.profileIndex + 1}: ${error instanceof Error ? error.message : String(error)}`);
			return this.retry();
		}
		this.socket = socket;
		const fail = (reason: string) => {
			if (this.socket !== socket) return;
			this.log('error', reason);
			this.drop();
			this.retry();
		};
		this.openTimer = setTimeout(() => fail(`Profile ${this.profileIndex + 1} did not answer in time`), this.timings.connect);
		socket.onopen = () => {
			if (this.socket !== socket) return;
			clearTimeout(this.openTimer);
			this.tries = 0;
			this.setStatus('connected');
			this.log('success', `Connected with profile ${this.profileIndex + 1}`);
			this.flush();
		};
		socket.onmessage = (event) => {
			if (this.socket === socket) this.receive(String(event.data));
		};
		socket.onerror = () => fail(`Connection with profile ${this.profileIndex + 1} failed`);
		socket.onclose = () => fail(`Connection with profile ${this.profileIndex + 1} closed`);
	}

	/** Closes the socket and forgets everything tied to it; requests in flight go back into the queue. */
	private drop(): void {
		clearTimeout(this.openTimer);
		const socket = this.socket;
		this.socket = null;
		if (socket) {
			socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
			socket.close();
		}
		for (const [arg, batch] of this.inflight) {
			clearTimeout(batch.timer);
			for (const name of batch.names) this.queue.add(name);
			this.inflight.delete(arg);
		}
		this.devices.clear();
		this.subscribed.clear();
		for (const arg of [...this.listings.keys()]) this.endListing(arg);
		for (const tag of [...this.answers.keys()]) this.answer(tag, null);
	}

	private endListing(arg: string): void {
		const listing = this.listings.get(arg);
		if (!listing) return;
		clearTimeout(listing.timer);
		this.listings.delete(arg);
		listing.resolve(listing.devices);
	}

	private retry(): void {
		if (this.stopped || !this.profiles.length) return this.setStatus('idle');
		this.setStatus('reconnecting');
		this.profileIndex = (this.profileIndex + 1) % this.profiles.length;
		this.tries++;
		let wait = this.timings.retry;
		if (this.tries >= this.timings.maxTries) {
			this.tries = 0;
			wait = this.timings.pause;
			this.log('error', `No connection after ${this.timings.maxTries} tries, trying again in ${wait / 1000} s`);
		}
		this.retryTimer = setTimeout(() => this.open(), wait);
	}

	/** Sends the queued device requests as one; waits for the connection if there is none. */
	private flush(): void {
		clearTimeout(this.batchTimer);
		this.batchTimer = undefined;
		const profile = this.profile;
		if (this.status !== 'connected' || !profile) return;
		const names = [...this.queue].filter((name) => this.waiters.has(name));
		this.queue.clear();
		if (!names.length) return;

		const arg = names.length > 1 ? `(${names.join('|')})` : names[0]!;
		this.inflight.set(arg, { names, timer: setTimeout(() => this.settle(arg), this.timings.request) });
		this.send(protocols[profile.type].list(arg));
	}

	/** A request is answered or timed out: whoever still waits for one of its devices gets null. */
	private settle(arg: string): void {
		const batch = this.inflight.get(arg);
		if (!batch) return;
		clearTimeout(batch.timer);
		this.inflight.delete(arg);
		for (const name of batch.names) {
			const stillAsked = this.queue.has(name) || [...this.inflight.values()].some((other) => other.names.includes(name));
			if (!stillAsked) this.resolve(name, this.devices.get(name) ?? null);
		}
	}

	private resolve(name: string, device: FhemDevice | null): void {
		const waiters = this.waiters.get(name);
		this.waiters.delete(name);
		if (device) this.subscribe(name);
		for (const waiter of waiters ?? []) waiter(device);
	}

	private subscribe(name: string): void {
		const subscribe = this.profile && protocols[this.profile.type].subscribe;
		if (!subscribe || this.subscribed.has(name) || this.status !== 'connected') return;
		this.subscribed.add(name);
		this.send(subscribe(name));
	}

	private receive(frame: string): void {
		const profile = this.profile;
		if (!profile) return;
		for (const message of protocols[profile.type].parse(frame, this.devices.keys())) this.handle(message);
	}

	private handle(message: FhemMessage): void {
		switch (message.type) {
			case 'list': {
				const listing = this.listings.get(message.arg);
				if (listing) {
					listing.devices.push(...message.devices);
					if (message.done) this.endListing(message.arg);
					return;
				}
				for (const device of message.devices) {
					this.devices.set(device.device, device);
					this.resolve(device.device, device);
				}
				if (message.done) this.settle(message.arg);
				return;
			}
			case 'update':
				return this.update(message.device, message.changes, message.times);
			case 'reply': {
				const tagged = /^(fnanswer\d+):([\s\S]*)$/.exec(message.text);
				if (tagged && this.answers.has(tagged[1]!)) return this.answer(tagged[1]!, tagged[2]!);
				return this.log('warn', message.text);
			}
		}
	}

	private update(name: string, changes: Record<string, unknown>, times: Record<string, string>): void {
		const device = this.devices.get(name);
		if (!device) return;
		const now = fhemTime();
		for (const [key, value] of Object.entries(changes)) {
			// the device's state line counts as the state reading, unless that changed on its own line or the device
			// has none (e.g. HTTPMOD devices: STATE without a state reading)
			const reading = key === 'STATE' ? 'state' : key;
			if (key === 'STATE' && ('state' in changes || !('state' in device.readings))) continue;
			device.readings[reading] = { Value: value as ReadingValue, Time: times[reading] ?? now };
		}
		for (const listener of this.listeners.values()) {
			if (listener.device === name) listener.handler(device);
		}
	}
}

/** Whether a profile connects at all, without touching a running connection. */
export function testConnection(
	profile: ConnectionProfile,
	createSocket: SocketFactory = browserSocket,
	timeout = defaultTimings.connect,
): Promise<boolean> {
	return new Promise((resolve) => {
		const protocol = protocols[profile.type];
		let socket: SocketLike;
		try {
			socket = createSocket(protocol.url(profile), protocol.subprotocol);
		} catch {
			return resolve(false);
		}
		const done = (ok: boolean) => {
			clearTimeout(timer);
			socket.onopen = socket.onerror = socket.onclose = null;
			socket.close();
			resolve(ok);
		};
		const timer = setTimeout(() => done(false), timeout);
		socket.onopen = () => done(true);
		socket.onerror = socket.onclose = () => done(false);
	});
}
