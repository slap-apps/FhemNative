// The Stripe Customer Portal for the signed-in user: cancel, change the payment method, download invoices.
// POST { returnUrl } → { url }. 404 no-customer when the user never started a checkout.
// Env: STRIPE_SECRET_KEY. The portal's options (cancel, plan switch) are set in Stripe's dashboard.
import { cors, reply, returnUrlOf, stripeReturn, userOf } from '../_shared/http.ts';
import { customerIdOf } from '../_shared/customers.ts';
import { stripe, stripeReady } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return reply(405, { error: 'method-not-allowed' });
	if (!stripeReady()) return reply(503, { error: 'stripe-not-configured' });
	const user = await userOf(req);
	if (!user) return reply(401, { error: 'not-signed-in' });

	const body = await req.json().catch(() => ({}));
	const returnUrl = returnUrlOf(req, body.returnUrl);
	if (!returnUrl) return reply(400, { error: 'invalid-return-url' });
	const customer = await customerIdOf(user.id);
	if (!customer) return reply(404, { error: 'no-customer' });

	try {
		const session = await stripe.billingPortal.sessions.create({ customer, return_url: stripeReturn(returnUrl).toString() });
		return reply(200, { url: session.url });
	} catch (error) {
		console.error('portal failed', error);
		return reply(502, { error: 'stripe-error' });
	}
});
