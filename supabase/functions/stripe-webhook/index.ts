// Stripe's events → public.subscriptions, the only writer of that table. Verifies Stripe's signature; each event
// re-reads the subscription from Stripe, so events arriving late or twice still leave the current state.
// Events to send (Stripe dashboard → webhook endpoint): checkout.session.completed, customer.subscription.created,
// customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed.
// Env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. Deployed without JWT check (supabase/config.jsonc).
import Stripe from 'npm:stripe@18.0.0';
import { db, userIdOfCustomer } from '../_shared/customers.ts';
import { stripe, stripeReady, subscriptionRow } from '../_shared/stripe.ts';

const SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
const crypto = Stripe.createSubtleCryptoProvider();
const ok = (body: unknown = { received: true }) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

async function sync(subscriptionId: string) {
	const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['items.data.price.product'] });
	const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
	const userId = sub.metadata?.user_id || await userIdOfCustomer(customerId);
	if (!userId) return console.warn('subscription without a FhemNative user', sub.id);
	const { error } = await db.from('subscriptions').upsert(subscriptionRow(sub, userId));
	if (error) throw error;
}

Deno.serve(async (req) => {
	if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
	if (!stripeReady() || !SECRET) return new Response('not configured', { status: 503 });

	let event: Stripe.Event;
	try {
		event = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get('stripe-signature') ?? '', SECRET, undefined, crypto);
	} catch {
		return new Response('invalid signature', { status: 400 });
	}

	try {
		switch (event.type) {
			case 'checkout.session.completed': {
				const subscription = event.data.object.subscription;
				if (subscription) await sync(typeof subscription === 'string' ? subscription : subscription.id);
				break;
			}
			case 'customer.subscription.created':
			case 'customer.subscription.updated':
			case 'customer.subscription.deleted':
			case 'customer.subscription.paused':
			case 'customer.subscription.resumed':
				await sync(event.data.object.id);
				break;
			default:
				return ok({ ignored: event.type });
		}
		return ok();
	} catch (error) {
		// 500: Stripe retries the event later
		console.error('webhook failed', event.type, error);
		return new Response('failed', { status: 500 });
	}
});
