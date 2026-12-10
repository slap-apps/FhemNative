// Starts a subscription: a Stripe Checkout Session for the signed-in user.
// POST { plan: 'supporter' | 'plus', interval: 'month' | 'year', returnUrl } → { url } to send the browser to.
// One running subscription per user: Plus includes Supporter, so a Supporter switches in the portal (stripe-portal
// with `upgrade`) instead of paying for both; 409 already-subscribed { plan } otherwise.
// Stripe sends the user back to returnUrl?checkout=done (or returnUrl on cancel); the row appears via stripe-webhook.
// Env: STRIPE_SECRET_KEY; STRIPE_TAX=off skips Stripe Tax (a test account without tax settings); APP_URL (stripeReturn).
import { cors, reply, returnUrlOf, stripeReturn, userOf } from '../_shared/http.ts';
import { customerFor, db } from '../_shared/customers.ts';
import { lookupKey, plans, stripe, stripeReady, type Plan } from '../_shared/stripe.ts';

const tax = Deno.env.get('STRIPE_TAX') !== 'off';
// One checkbox (Stripe has no second one): the terms and the early start of the service (§ 356 Abs. 4 BGB).
// Needs the terms URL in Stripe's public details, or Stripe refuses the session.
const consent =
	'Ich akzeptiere die [AGB](https://slap-apps.de/agb-fhemnative) von Slap Apps und verlange ausdrücklich, dass das Abo sofort ' +
	'beginnt. Widerrufe ich, zahle ich nur den anteiligen Betrag bis zum Widerruf.';

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return reply(405, { error: 'method-not-allowed' });
	if (!stripeReady()) return reply(503, { error: 'stripe-not-configured' });
	const user = await userOf(req);
	if (!user) return reply(401, { error: 'not-signed-in' });

	const body = await req.json().catch(() => ({}));
	const plan = body.plan as Plan, interval = body.interval;
	if (!plans.includes(plan) || (interval !== 'month' && interval !== 'year')) return reply(400, { error: 'invalid-plan' });
	const given = returnUrlOf(req, body.returnUrl);
	if (!given) return reply(400, { error: 'invalid-return-url' });
	const returnUrl = stripeReturn(given);

	const { data: running } = await db.from('subscriptions').select('plan').eq('user_id', user.id)
		.in('status', ['active', 'trialing', 'past_due']).limit(1);
	if (running?.length) return reply(409, { error: 'already-subscribed', plan: running[0]!.plan });

	const price = (await stripe.prices.list({ lookup_keys: [lookupKey(plan, interval)], active: true, limit: 1 })).data[0];
	if (!price) return reply(503, { error: 'price-missing' });

	try {
		const customer = await customerFor(user);
		const success = new URL(returnUrl);
		success.searchParams.set('checkout', 'done');
		const session = await stripe.checkout.sessions.create({
			mode: 'subscription',
			customer,
			line_items: [{ price: price.id, quantity: 1 }],
			client_reference_id: user.id,
			subscription_data: { metadata: { user_id: user.id } },
			allow_promotion_codes: true,
			locale: 'auto',
			success_url: success.toString(),
			cancel_url: returnUrl.toString(),
			consent_collection: { terms_of_service: 'required' },
			custom_text: { terms_of_service_acceptance: { message: consent } },
			...(tax && {
				automatic_tax: { enabled: true },
				// Stripe Tax needs the address; a business can add its VAT id
				billing_address_collection: 'required' as const,
				customer_update: { address: 'auto' as const, name: 'auto' as const },
				tax_id_collection: { enabled: true },
			}),
		});
		return reply(200, { url: session.url });
	} catch (error) {
		console.error('checkout failed', error);
		return reply(502, { error: 'stripe-error' });
	}
});
