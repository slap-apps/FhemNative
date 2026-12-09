import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// The one Supabase client (accounts, subscriptions), or null when this build has no project configured: then every
// account feature hides itself. The session lives in localStorage under our prefix, since the FHEM bundle shares
// localStorage with every page FHEMWEB serves.
let client: SupabaseClient | null | undefined;
export function useSupabase() {
	if (client === undefined) {
		const { url, key } = useRuntimeConfig().public.supabase;
		client = url && key ? createClient(url, key, { auth: { storageKey: 'fhemnative.auth' } }) : null;
	}
	return client;
}
