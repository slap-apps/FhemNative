// The project's API keys as Supabase provides them to Edge Functions: the new keys (SUPABASE_SECRET_KEYS /
// SUPABASE_PUBLISHABLE_KEYS, a JSON object of name -> key) first, the JWT keys as a fallback.

function firstKey(variable: string): string | undefined {
	const raw = Deno.env.get(variable);
	if (!raw) return undefined;
	try {
		const parsed = JSON.parse(raw);
		const values = Array.isArray(parsed) ? parsed : Object.values(parsed);
		return values.find((value): value is string => typeof value === 'string' && value.length > 0);
	} catch {
		return raw;
	}
}

export const secretKey = (): string => firstKey('SUPABASE_SECRET_KEYS') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
export const publishableKey = (): string => firstKey('SUPABASE_PUBLISHABLE_KEYS') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
