// FhemNative's relay (FhemNative Plus): FHEM's relay module (98_FhemNativeRelay.pm) keeps a websocket here, the app
// connects to it from anywhere, and the relay passes on what both encrypt end to end. One Durable Object per FHEM
// instance (instance.ts). This part checks who connects before anything reaches it:
//
//   /v1/fhem/<instance>  the module: Authorization: Bearer <its secret>, X-FhemNative-Pairing: <code> once, to claim a
//                        pairing code (public.relay_claim); else the secret's hash must match the instance's
//   /v1/app/<instance>   the app: subprotocols `fhemnative.v1` and `fhemnative.auth.<Supabase access token>` (browsers
//                        can't set headers on a websocket); the user must own the instance
//
// Both need the owner's FhemNative Plus (402) and wss (403 over plain ws://). Answers: 400 bad request, 401 not paired /
// not signed in, 402 no Plus, 403 not wss, 404 no such instance (also for someone else's), 426 not a websocket, 503 the
// backend didn't answer.
// Never logged: Authorization, X-FhemNative-Pairing, the protocol header (they carry secrets and tokens).
import { claim, hasPlus, instanceOf, sha256hex, touchInstance, userOf, type Env } from './supabase';

export { Instance } from './instance';

const text = (status: number, body: string) => new Response(`${body}\n`, { status });

function sameText(a: string, b: string) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

type Who = { owner: string, secretHash?: string, exp?: number };

async function fhem(request: Request, env: Env, id: string): Promise<Who | Response> {
	const secret = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{32,128})$/)?.[1];
	if (!secret) return text(401, 'not paired');
	const secretHash = await sha256hex(secret);
	const code = request.headers.get('x-fhemnative-pairing');
	if (code) {
		if (!/^[A-Za-z0-9_-]{16,128}$/.test(code)) return text(401, 'pairing code invalid or expired');
		const owner = await claim(env, id, await sha256hex(code), secretHash);
		return owner ? { owner, secretHash } : text(401, 'pairing code invalid or expired');
	}
	const instance = await instanceOf(env, id);
	if (!instance?.secret_hash || !sameText(instance.secret_hash, secretHash)) return text(401, 'not paired');
	return { owner: instance.owner, secretHash };
}

async function app(request: Request, env: Env, id: string): Promise<Who | Response> {
	const offered = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((p) => p.trim());
	const token = offered.find((p) => p.startsWith('fhemnative.auth.'))?.slice('fhemnative.auth.'.length);
	if (!offered.includes('fhemnative.v1') || !token) return text(400, 'subprotocols fhemnative.v1 and fhemnative.auth.<token> expected');
	const user = await userOf(env, token);
	if (!user) return text(401, 'not signed in');
	const instance = await instanceOf(env, id);
	if (!instance || instance.owner !== user) return text(404, 'no such instance');
	// the token's expiry, checked again while the socket stays open (Supabase has verified the token above)
	let exp = 0;
	try {
		exp = Number(JSON.parse(atob(token.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/'))).exp) || 0;
	} catch {
		// no expiry readable: the hourly check closes it, the app signs in again
	}
	return { owner: user, exp };
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === '/') return text(200, 'FhemNative relay');
		const route = url.pathname.match(/^\/v1\/(fhem|app)\/([A-Za-z0-9_-]{8,64})$/);
		if (!route) return text(404, 'not found');
		// wss only: over ws:// the module's secret and the app's token would cross the internet readable (a relayUrl
		// set to ws:// by hand); wrangler dev (NO_JURISDICTION, see below) runs on plain http
		if (url.protocol !== 'https:' && env.NO_JURISDICTION !== '1') return text(403, 'wss only');
		if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return text(426, 'websocket only');
		const [, role, id] = route as [string, 'fhem' | 'app', string];
		try {
			const who = role === 'fhem' ? await fhem(request, env, id) : await app(request, env, id);
			if (who instanceof Response) return who;
			if (!(await hasPlus(env, who.owner))) return text(402, 'no FhemNative Plus');
			if (role === 'fhem') ctx.waitUntil(touchInstance(env, id).catch((error) => console.error('relay: touch failed', String(error))));
			// a fresh request: nothing of the client's goes on, only what was checked here
			const headers = new Headers({ upgrade: 'websocket', 'x-relay-role': role, 'x-relay-owner': who.owner, 'x-relay-instance': id });
			if (who.secretHash) headers.set('x-relay-secret', who.secretHash);
			if (who.exp) headers.set('x-relay-exp', String(who.exp));
			// EU jurisdiction: the instance's Durable Object runs and keeps its state only in EU data centres (privacy policy)
			const instances = env.NO_JURISDICTION === '1' ? env.INSTANCE : env.INSTANCE.jurisdiction('eu');
			return instances.get(instances.idFromName(id)).fetch('https://relay/connect', { headers });
		} catch (error) {
			console.error('relay: backend failed', String(error));
			return text(503, 'try again later');
		}
	},
} satisfies ExportedHandler<Env>;
