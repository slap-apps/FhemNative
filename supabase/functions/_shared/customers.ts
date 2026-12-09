// The Stripe customer of a FhemNative user: one per user, created on the first checkout, kept in public.customers.
import { createClient, type User } from 'npm:@supabase/supabase-js@2.119.2';
import { secretKey } from './keys.ts';
import { stripe } from './stripe.ts';

export const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey());

export async function customerIdOf(userId: string): Promise<string | null> {
	const { data } = await db.from('customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
	return data?.stripe_customer_id ?? null;
}

export async function customerFor(user: User): Promise<string> {
	const known = await customerIdOf(user.id);
	if (known) return known;
	const customer = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
	const { error } = await db.from('customers').insert({ user_id: user.id, stripe_customer_id: customer.id });
	if (!error) return customer.id;
	// two checkouts at once: the other one's customer wins, this one goes
	await stripe.customers.del(customer.id);
	return (await customerIdOf(user.id))!;
}

/** The user a Stripe customer belongs to. */
export async function userIdOfCustomer(customerId: string): Promise<string | null> {
	const { data } = await db.from('customers').select('user_id').eq('stripe_customer_id', customerId).maybeSingle();
	return data?.user_id ?? null;
}
