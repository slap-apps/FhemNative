// The Stripe Customer Portal for the signed-in user: cancel, change the payment method, download invoices, switch.
// POST { returnUrl, upgrade? } → { url }. 404 no-customer when the user never started a checkout.
// `upgrade: 'plus'` opens the portal straight on the confirmation of switching the running Supporter subscription to
// Plus, same billing interval; the portal's settings decide the rest (charged at once, prorated). 404 no-supporter.
// Env: STRIPE_SECRET_KEY. The portal's options (cancel, plan switch) are set in Stripe's dashboard.
import type Stripe from 'npm:stripe@18.0.0';
import { cors, reply, returnUrlOf, stripeReturn, userOf } from '../_shared/http.ts';
import { customerIdOf, db } from '../_shared/customers.ts';
import { lookupKey, stripe, stripeReady } from '../_shared/stripe.ts';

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
		let flow: Stripe.BillingPortal.SessionCreateParams.FlowData | undefined;
		if (body.upgrade === 'plus') {
			const { data: rows } = await db.from('subscriptions').select('id').eq('user_id', user.id).eq('plan', 'supporter')
				.in('status', ['active', 'trialing', 'past_due']).limit(1);
			if (!rows?.length) return reply(404, { error: 'no-supporter' });
			const item = (await stripe.subscriptions.retrieve(rows[0]!.id)).items.data[0]!;
			const interval = item.price.recurring?.interval === 'year' ? 'year' : 'month';
			const price = (await stripe.prices.list({ lookup_keys: [lookupKey('plus', interval)], active: true, limit: 1 })).data[0];
			if (!price) return reply(503, { error: 'price-missing' });
			const done = new URL(stripeReturn(returnUrl));
			done.searchParams.set('checkout', 'done');
			flow = {
				type: 'subscription_update_confirm',
				subscription_update_confirm: { subscription: rows[0]!.id, items: [{ id: item.id, price: price.id, quantity: 1 }] },
				after_completion: { type: 'redirect', redirect: { return_url: done.toString() } },
			};
		}
		const session = await stripe.billingPortal.sessions.create({ customer, return_url: stripeReturn(returnUrl).toString(), ...(flow && { flow_data: flow }) });
		return reply(200, { url: session.url });
	} catch (error) {
		console.error('portal failed', error);
		return reply(502, { error: 'stripe-error' });
	}
});
