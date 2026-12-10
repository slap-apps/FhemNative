import { FunctionsHttpError } from '@supabase/supabase-js';
import { protocols, relaySocket, type RelayTarget } from '@org/fhem';
import type { RemoteAccess } from './useSettings';

/**
 * Remote access (FhemNative Plus): FHEM's relay module (98_FhemNativeRelay.pm) keeps a link to the relay, and the app
 * reaches FHEMWEB through it when home is out of reach (useFhem adds the relay as the last profile).
 *
 * Set up at home, connected directly to FHEMWEB: a pairing code from `relay-pair`, then in FHEM `update all` (the
 * module comes with the FHEM bundle), `reload`, `define`, `set … pair <code>`; the module makes its own secret and key,
 * `get … key` hands the key over. Another device joins at home by reading the key from FHEM, or anywhere by the code a
 * set-up device shows (QR code or text). Nothing secret goes on a command line: FHEM logs those at verbose 5 (the
 * pairing code is spent seconds later).
 */
const DEFAULT_RELAY = 'wss://relay.fhemnative.de';
/** a push rule as the module's pushRules attribute holds it (98_FhemNativeRelay.pm) */
/** to: the push subscriptions (devices) to notify by their ids; none: all of the user's */
export type PushRule = { id: string, device: string, reading: string, when: 'any' | 'eq' | 'ne' | 'gt' | 'lt', value?: string, title: string, text?: string, to?: string[] };
export type SetupStep = 'code' | 'install' | 'pair' | 'relay' | 'test';
type Found = { device: string, instance: string };

const decodeKey = (key: string) => Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** the signed-in user's access token for the relay, refreshed when it is about to expire */
export async function relayToken() {
	const supabase = useSupabase();
	if (!supabase) return null;
	let { session } = (await supabase.auth.getSession()).data;
	if (session && (session.expires_at ?? 0) * 1000 < Date.now() + 60_000) session = (await supabase.auth.refreshSession()).data.session;
	return session?.access_token ?? null;
}

/** what the relay socket needs for this access */
export const relayTarget = (access: RemoteAccess, onEnd?: RelayTarget['onEnd']): RelayTarget => ({
	url: access.url, instance: access.instance, key: decodeKey(access.key), token: relayToken, onEnd,
});

export const useRemote = createSharedComposable(() => {
	const { remote } = useSettings();
	const { client, status, profile } = useFhem();
	const demo = useDemoMode();
	const supabase = useSupabase();
	const { relayUrl, fhemUpdateUrl } = useRuntimeConfig().public;

	/** connected straight to FHEMWEB (not the demo, not through the relay): the only way to set it up */
	const atHome = computed(() => status.value === 'connected' && !demo.value && profile.value?.type === 'fhemweb' && !profile.value.relay);
	const perl = (expression: string, timeout = 20_000) => client.evaluate(expression, timeout);
	// a FHEM command's output ('' when it has none); null without an answer
	const run = (command: string) => perl(`fhem(q{${command}}, 1) // ""`);

	/** the relay module's device in this FHEM; null when there is none, undefined when FHEM didn't answer */
	async function find(): Promise<Found | null | undefined> {
		const list = await perl('join(",", map { "$_=" . ($defs{$_}{INSTANCE} // "") } grep { ($defs{$_}{TYPE} // "") eq "FhemNativeRelay" } sort keys %defs)');
		if (list === null) return undefined;
		const [device, instance] = (list.split(',')[0] ?? '').split('=');
		return device && instance ? { device, instance } : null;
	}
	// whether this FHEM has the module set up (for "add this device"), looked up whenever home is reached
	const here = ref<Found | null>(null);
	watch(atHome, async (home) => (here.value = home ? ((await find()) ?? null) : null), { immediate: true });

	/** a connection through the relay to FHEMWEB and back: null when it works, else why not */
	function test(access: RemoteAccess): Promise<string | null> {
		const url = protocols.fhemweb.url({ IP: 'relay', PORT: '', WSS: true, type: 'fhemweb', basicAuth: access.basicAuth, USER: access.USER, PASSW: access.PASSW });
		return new Promise((resolve) => {
			const socket = relaySocket(relayTarget(access), url);
			const done = (result: string | null) => {
				clearTimeout(timer);
				socket.onopen = socket.onclose = null;
				socket.close();
				resolve(result);
			};
			const timer = setTimeout(() => done('timeout'), 15_000);
			socket.onopen = () => done(null);
			socket.onclose = (event) => done(`${(event as { code: number }).code} ${(event as { reason: string }).reason}`);
		});
	}

	const login = () => ({ basicAuth: profile.value?.basicAuth ?? false, USER: profile.value?.USER ?? '', PASSW: profile.value?.PASSW ?? '' });
	const validKey = (key: string | null | undefined): key is string => !!key && /^[A-Za-z0-9_-]{43}$/.test(key);

	async function pairingCode(instance?: string): Promise<{ instance: string, code: string } | string> {
		const { data, error } = await supabase!.functions.invoke<{ instance: string, code: string }>('relay-pair', { body: instance ? { instance } : {} });
		if (data) return data;
		const code = error instanceof FunctionsHttpError ? (await error.context.json().catch(() => ({}))).error : undefined;
		return code ?? 'network';
	}

	/**
	 * Sets remote access up for the FHEM this device is connected to; `step` hears each step as it starts. null when it
	 * worked (then it is on for this device), else an error key (remote.error.*) or FHEM's own message.
	 */
	async function setup(step: (step: SetupStep) => void): Promise<string | null> {
		if (!atHome.value || !supabase) return 'not-home';
		step('code');
		const found = await find();
		if (found === undefined) return 'no-answer';
		// paired before (from another device, or earlier): the same instance gets a new code; else a new one
		let pair = await pairingCode(found?.instance);
		const created = !found || pair === 'no-instance';
		if (pair === 'no-instance') pair = await pairingCode();
		if (typeof pair === 'string') return pair;
		const result = await install(pair, found, step);
		// an instance made for this attempt goes again when the attempt failed: none left behind unpaired
		if (result && created) await supabase.from('relay_instances').delete().eq('id', pair.instance);
		return result;
	}

	async function install(pair: { instance: string, code: string }, found: Found | null, step: (step: SetupStep) => void): Promise<string | null> {

		step('install');
		const file = 'join("", $attr{global}{modpath}, "/FHEM/98_FhemNativeRelay.pm")';
		const stamp = async () => (await perl(`(stat(${file}))[9] // 0`)) ?? '0';
		const before = await stamp();
		// shortcut: in dev builds, `fhemnative.dev.updateUrl` in localStorage points FHEM's update elsewhere (a test server)
		const updateUrl = (import.meta.dev && localStorage.getItem('fhemnative.dev.updateUrl')) || fhemUpdateUrl;
		await run(`update all ${updateUrl}`);
		// FHEM updates in the background: the file arrives or changes, or stays when it was current already
		for (let i = 0; i < (before === '0' ? 90 : 15); i++) {
			const now = await stamp();
			if (now !== '0' && now !== before) break;
			await sleep(1000);
		}
		if ((await stamp()) === '0') return 'install-failed';
		await run('reload 98_FhemNativeRelay');

		step('pair');
		// a name of its own: `fhemnative` is often taken (the shared config's dummy)
		const device = found?.device ?? (await perl('do { my $n = "fhemnative_relay"; my $i = 2; $n = "fhemnative_relay$i", $i++ while defined $defs{$n}; $n }')) ?? 'fhemnative_relay';
		if (found?.instance !== pair.instance) {
			if (found) await run(`delete ${device}`);
			const out = await run(`define ${device} FhemNativeRelay ${pair.instance}`);
			if (out) return out;
		}
		await run(relayUrl === DEFAULT_RELAY ? `deleteattr ${device} relayUrl` : `attr ${device} relayUrl ${relayUrl}`);
		const paired = await run(`set ${device} pair ${pair.code}`);
		if (paired) return paired;
		const key = (await run(`get ${device} key`))?.trim();
		if (!validKey(key)) return 'no-key';

		step('relay');
		let state = '';
		for (let i = 0; i < 30 && state !== 'connected'; i++) {
			state = (await perl(`ReadingsVal("${device}","state","")`)) ?? '';
			if (state !== 'connected') await sleep(1000);
		}
		if (state !== 'connected') return (await perl(`ReadingsVal("${device}","lastError","")`)) || 'relay-failed';

		step('test');
		const access: RemoteAccess = { url: relayUrl, instance: pair.instance, key, device, ...login() };
		const failed = await test(access);
		if (failed) return failed;
		remote.value = access;
		here.value = { device, instance: pair.instance };
		return null;
	}

	/** This device joins remote access FHEM already has (set up from another device): the key comes from FHEM. */
	async function join(): Promise<string | null> {
		if (!atHome.value) return 'not-home';
		const found = await find();
		if (!found) return 'no-module';
		const key = (await run(`get ${found.device} key`))?.trim();
		if (!validKey(key)) return 'no-key';
		const url = (await perl(`AttrVal("${found.device}","relayUrl","${DEFAULT_RELAY}")`))?.trim() || relayUrl;
		const access: RemoteAccess = { url, instance: found.instance, key, device: found.device, ...login() };
		const failed = await test(access);
		if (failed) return failed;
		remote.value = access;
		return null;
	}

	/**
	 * This device's remote access as a code for another of the user's devices (QR code or text): `fhemnative-remote:1:`
	 * and base64url JSON {u: relay, i: instance, k: key, d: FHEM device, a: [user, password] when FHEMWEB has a login}.
	 * It is a credential: the key opens the connection (the relay still wants the account's sign-in).
	 */
	const shareCode = computed(() => {
		const r = remote.value;
		if (!r) return null;
		const data = { u: r.url, i: r.instance, k: r.key, d: r.device, ...(r.basicAuth && { a: [r.USER, r.PASSW] }) };
		return `fhemnative-remote:1:${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
	});

	/** remote access from such a code, tested through the relay before it is kept: null, or why not */
	async function joinByCode(text: string): Promise<string | null> {
		const match = /^fhemnative-remote:1:([A-Za-z0-9_-]+)$/.exec(text.trim());
		if (!match) return 'bad-code';
		let data: { u?: unknown, i?: unknown, k?: unknown, d?: unknown, a?: unknown };
		try {
			data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(match[1]!.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))));
		} catch {
			return 'bad-code';
		}
		const login = Array.isArray(data.a) && data.a.length === 2 && data.a.every((v) => typeof v === 'string') ? data.a as [string, string] : null;
		if (typeof data.u !== 'string' || !/^wss?:\/\/[A-Za-z0-9.:-]+$/.test(data.u) || typeof data.i !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(data.i)
			|| !validKey(data.k as string) || typeof data.d !== 'string' || !/^[\w.]+$/.test(data.d)) return 'bad-code';
		const access: RemoteAccess = { url: data.u, instance: data.i, key: data.k as string, device: data.d, basicAuth: !!login, USER: login?.[0] ?? '', PASSW: login?.[1] ?? '' };
		// the relay lets in only the instance's owner: signed in with the same account as the device that showed the code
		if (!(await relayToken())) return 'not-signed-in';
		const failed = await test(access);
		if (failed) return failed;
		remote.value = access;
		return null;
	}

	/** FHEM's `save`: the module's define into fhem.cfg, so it survives a restart */
	const save = () => run('save');

	/** forgets remote access on this device (FHEM and other devices keep theirs) */
	const forget = () => (remote.value = null);

	/**
	 * Deletes an instance of this user (relay_instances): the relay lets its module in no more (it closes it at its next
	 * hourly check at the latest), and every device loses remote access to that FHEM. This device forgets it too.
	 */
	async function deleteInstance(id: string): Promise<boolean> {
		const { error } = await supabase!.from('relay_instances').delete().eq('id', id);
		if (error) return false;
		if (remote.value?.instance === id) forget();
		if (here.value?.instance === id) here.value = null;
		return true;
	}

	/**
	 * Ends remote access for the FHEM this device is connected to: the relay module's device goes from FHEM (with its
	 * secret and key) and the instance from the account. null when it worked, else an error key or FHEM's message.
	 * FHEM's `save` afterwards keeps it out of fhem.cfg.
	 */
	async function removeHere(): Promise<string | null> {
		if (!atHome.value) return 'not-home';
		const found = await find();
		if (found === undefined) return 'no-answer';
		if (found) {
			const out = await run(`delete ${found.device}`);
			if (out) return out;
		}
		const instance = found?.instance ?? remote.value?.instance;
		if (instance && !(await deleteInstance(instance))) return 'network';
		forget();
		here.value = null;
		return null;
	}

	// ---- push rules: the module's pushRules attribute, read and written over the connection (home or relay) ----
	const ruleDevice = () => remote.value?.device ?? here.value?.device;

	/** the rules, or null without a connection or module */
	async function readRules(): Promise<PushRule[] | null> {
		const device = ruleDevice();
		const raw = device ? await perl(`AttrVal("${device}","pushRules","[]")`) : null;
		if (raw === null) return null;
		try {
			const rules = JSON.parse(raw || '[]');
			return Array.isArray(rules) ? rules : [];
		} catch {
			return [];
		}
	}

	/** stores the rules in FHEM (the attribute; `save` keeps them in fhem.cfg): null, or FHEM's message */
	async function writeRules(rules: PushRule[]): Promise<string | null> {
		const device = ruleDevice();
		if (!device) return 'no-module';
		if (!rules.length) return (await run(`deleteattr ${device} pushRules`)) || null;
		// base64: quotes, braces and umlauts reach FHEM's command line untouched
		const json = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(rules))));
		const out = await perl(`fhem("attr ${device} pushRules " . MIME::Base64::decode_base64("${json}"), 1) // ""`);
		return out === null ? 'no-answer' : out || null;
	}

	return { remote, atHome, here, setup, join, shareCode, joinByCode, save, forget, removeHere, deleteInstance, readRules, writeRules };
});
