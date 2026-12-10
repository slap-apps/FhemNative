// A pairing code for remote access (FhemNative Plus): the app sends it to FHEM's relay module (`set … pair <code>`),
// and the module claims it with its first connection to the relay (public.relay_claim).
// POST { instance?, name? } → { instance, code, expiresAt }. Without `instance` a new instance is made (at most
// MAX_INSTANCES per user); with one of the user's own instances it is paired again (new secret, new key: its devices
// are added again). 401 not-signed-in, 402 no-plus, 404 no-instance, 409 too-many-instances.
// The code is single use, valid for 10 minutes, 192 bit; only its hash is kept. Instances never paired an hour after
// they were made (a setup that broke off) are deleted before counting, so they never use up the limit.
import { cors, reply, userOf } from '../_shared/http.ts';
import { db } from '../_shared/customers.ts';

const MAX_INSTANCES = 3;
const VALID_MINUTES = 10;

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = (length: number) => base64url(crypto.getRandomValues(new Uint8Array(length)));
const sha256 = async (text: string) =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return reply(405, { error: 'method-not-allowed' });
	const user = await userOf(req);
	if (!user) return reply(401, { error: 'not-signed-in' });
	const { data: plus, error: plusError } = await db.rpc('has_plus', { p_user: user.id });
	if (plusError) {
		console.error('has_plus failed', plusError);
		return reply(502, { error: 'database-error' });
	}
	if (!plus) return reply(402, { error: 'no-plus' });

	const body = await req.json().catch(() => ({}));
	const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 60) : 'FHEM';
	let instance: string;
	if (typeof body.instance === 'string') {
		const { data } = await db.from('relay_instances').select('id').eq('id', body.instance).eq('owner', user.id).maybeSingle();
		if (!data) return reply(404, { error: 'no-instance' });
		instance = data.id;
	} else {
		await db.from('relay_instances').delete().eq('owner', user.id).is('paired_at', null).lt('created_at', new Date(Date.now() - 3600_000).toISOString());
		const { count } = await db.from('relay_instances').select('id', { count: 'exact', head: true }).eq('owner', user.id);
		if ((count ?? 0) >= MAX_INSTANCES) return reply(409, { error: 'too-many-instances' });
		instance = `fn${random(15)}`;
		const { error } = await db.from('relay_instances').insert({ id: instance, owner: user.id, name });
		if (error) {
			console.error('instance insert failed', error);
			return reply(502, { error: 'database-error' });
		}
	}

	// one open code per instance: earlier unclaimed ones go
	await db.from('relay_pairings').delete().eq('instance_id', instance).is('claimed_at', null);
	const code = random(24);
	const expiresAt = new Date(Date.now() + VALID_MINUTES * 60_000).toISOString();
	const { error } = await db.from('relay_pairings').insert({ code_hash: await sha256(code), instance_id: instance, expires_at: expiresAt });
	if (error) {
		console.error('pairing insert failed', error);
		return reply(502, { error: 'database-error' });
	}
	return reply(200, { instance, code, expiresAt });
});
