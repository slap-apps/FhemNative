// Answers for functions the app calls from the browser: CORS (the app runs on app.fhemnative.de, localhost and in the
// FHEM bundle on any FHEM host; calls carry a bearer token, no cookies, so any origin is fine) and the signed-in user.
import { createClient, type User } from 'npm:@supabase/supabase-js@2.119.2';
import { publishableKey } from './keys.ts';

export const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
	'access-control-allow-methods': 'POST, OPTIONS',
};

export const reply = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

/** The user the request's token belongs to, or null. */
export async function userOf(req: Request): Promise<User | null> {
	const authorization = req.headers.get('authorization') ?? '';
	if (!authorization.startsWith('Bearer ')) return null;
	// the token goes in explicitly: without it getUser() looks for a stored session, which a function doesn't have
	const client = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), { auth: { persistSession: false } });
	const { data } = await client.auth.getUser(authorization.slice('Bearer '.length));
	return data.user ?? null;
}

/**
 * Where Stripe may send the user back: only a page on the origin the request came from (the browser sets Origin, a
 * page can't fake it), so a session can't be used to redirect someone elsewhere.
 */
export function returnUrlOf(req: Request, given: unknown): URL | null {
	const origin = req.headers.get('origin');
	if (!origin || typeof given !== 'string') return null;
	try {
		const url = new URL(given);
		return url.origin === origin && (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
	} catch {
		return null;
	}
}

const APP_URL = Deno.env.get('APP_URL') ?? 'https://app.fhemnative.de';
/**
 * The way back for Stripe: a page served over plain http from another host (the FHEM bundle on a LAN) gets the
 * hosted app's account page instead, since Stripe wants https there. APP_URL (default https://app.fhemnative.de).
 */
export function stripeReturn(url: URL): URL {
	const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	return url.protocol === 'http:' && !local ? new URL('/account', APP_URL) : url;
}
