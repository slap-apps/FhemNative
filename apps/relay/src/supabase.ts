// What the relay asks Supabase, with the secret key (bypasses RLS; never leaves the Worker). Errors throw: the caller
// answers 503 rather than letting anyone in when the backend can't be asked.
export interface Env {
	INSTANCE: DurableObjectNamespace<import('./instance').Instance>;
	SUPABASE_URL: string;
	SUPABASE_SECRET_KEY: string;
	/** VAPID key pair for web push: the public key (uncompressed P-256, base64url) also goes into the app */
	VAPID_PUBLIC_KEY: string;
	VAPID_PRIVATE_KEY: string;
	VAPID_SUBJECT: string;
	/** '1' only in local .dev.vars: push to any https endpoint (a stand-in push service), not just the browsers' */
	PUSH_ANY_HOST?: string;
	/** seconds between the checks of Plus, instance, secret and tokens; default 3600 (tests set a few) */
	RECHECK_SECONDS?: string;
	/** '1' only for wrangler dev: workerd has no jurisdictions, so the Durable Objects aren't pinned to the EU */
	NO_JURISDICTION?: string;
}

async function rest<T>(env: Env, path: string, init: RequestInit = {}): Promise<T> {
	const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
		...init,
		headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, 'content-type': 'application/json' },
	});
	if (!response.ok) throw new Error(`supabase ${path.split('?')[0]}: ${response.status}`);
	return (response.status === 204 ? null : await response.json()) as T;
}
const rpc = <T>(env: Env, name: string, args: Record<string, unknown>) => rest<T>(env, `rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });

/** whether the user has FhemNative Plus now (public.has_plus) */
export const hasPlus = (env: Env, user: string) => rpc<boolean>(env, 'has_plus', { p_user: user });

/** a module claims its pairing code: the owner, or null (public.relay_claim) */
export const claim = (env: Env, instance: string, codeHash: string, secretHash: string) =>
	rpc<string | null>(env, 'relay_claim', { p_instance: instance, p_code_hash: codeHash, p_secret_hash: secretHash });

/** notes that the instance's module is connected (relay_instances.last_seen_at) */
export const touchInstance = (env: Env, id: string) =>
	rest<null>(env, `relay_instances?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ last_seen_at: new Date().toISOString() }) });

export async function instanceOf(env: Env, id: string) {
	const rows = await rest<{ owner: string, secret_hash: string | null }[]>(env, `relay_instances?id=eq.${encodeURIComponent(id)}&select=owner,secret_hash`);
	return rows[0] ?? null;
}

/** the user a Supabase access token belongs to (Supabase checks signature and expiry), or null */
export async function userOf(env: Env, token: string): Promise<string | null> {
	const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${token}` } });
	if (response.status === 401 || response.status === 403) return null;
	if (!response.ok) throw new Error(`supabase auth: ${response.status}`);
	const user = (await response.json()) as { id?: unknown };
	return typeof user.id === 'string' ? user.id : null;
}

export type PushSubscription = { id: string, endpoint: string, p256dh: string, auth: string };
export const pushSubscriptions = (env: Env, owner: string) =>
	rest<PushSubscription[]>(env, `push_subscriptions?owner=eq.${encodeURIComponent(owner)}&select=id,endpoint,p256dh,auth`);
export const dropPushSubscription = (env: Env, id: string) => rest<null>(env, `push_subscriptions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });

export async function sha256hex(text: string) {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
	return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
