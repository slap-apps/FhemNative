// Stripe in Edge Functions, and a Stripe subscription as the row public.subscriptions keeps of it.
import Stripe from 'npm:stripe@18.0.0';

// Stripe's client throws without a key, which would stop every function from starting; callers check stripeReady()
export const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') || 'sk_unset', { httpClient: Stripe.createFetchHttpClient() });
export const stripeReady = () => Boolean(Deno.env.get('STRIPE_SECRET_KEY'));

export type Plan = 'supporter' | 'plus';
export const plans: Plan[] = ['supporter', 'plus'];
/** A plan's prices are found by lookup key in Stripe (`supporter_month`, `plus_year`, …), never by id in code. */
export const lookupKey = (plan: Plan, interval: 'month' | 'year') => `${plan}_${interval}`;

/** The row for a subscription retrieved with `expand: ['items.data.price.product']`. */
export function subscriptionRow(sub: Stripe.Subscription, userId: string) {
	const item = sub.items.data[0]!;
	const price = item.price;
	const product = price.product as Stripe.Product;
	// the period moved from the subscription to its items in newer API versions
	const periodEnd = (item as unknown as { current_period_end?: number }).current_period_end
		?? (sub as unknown as { current_period_end?: number }).current_period_end;
	return {
		id: sub.id,
		user_id: userId,
		plan: product.metadata?.plan || price.lookup_key?.split('_')[0] || 'supporter',
		status: sub.status,
		price_id: price.id,
		interval: price.recurring?.interval ?? 'month',
		current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
		cancel_at_period_end: sub.cancel_at_period_end,
		updated_at: new Date().toISOString(),
	};
}
