// The public cancel page's function ("Verträge hier kündigen", § 312k BGB): works without signing in, so the
// account's email identifies the contract. POST { email, name?, kind: 'ordinary' | 'extraordinary', reason?, end? }
// (end: 'YYYY-MM-DD', empty for the earliest possible) → { receivedAt, outcome, endsAt, mailed }.
// Ordinary: every running subscription of that email ends at its period end; a yearly plan past its first year ends
// after one month at the latest (§ 309 Nr. 9 BGB, the rest is refunded by hand). Extraordinary, a later end than
// possible, an unknown email or a Stripe error go to review. Each cancellation is stored (public.cancellations) and
// confirmed by mail to the customer (§ 312k Abs. 4), with a note to MAIL_NOTIFY; both name the subscriptions found
// (Supporter, Plus) and when each ends.
// Env: STRIPE_SECRET_KEY, SENDGRID_API_KEY, MAIL_FROM (a verified SendGrid sender), MAIL_NOTIFY. Deployed without
// JWT check (supabase/config.jsonc): anyone may cancel; the mail goes to the account's address, so the owner learns of it.
import type Stripe from 'npm:stripe@18.0.0';
import { db } from '../_shared/customers.ts';
import { cors, reply } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

const NOTIFY = Deno.env.get('MAIL_NOTIFY') ?? 'kontakt@slap-apps.de';
const RUNNING = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];
const DAY = 86_400_000;

type Outcome = 'done' | 'review' | 'none';

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return reply(405, { error: 'method-not-allowed' });

	const body = await req.json().catch(() => ({}));
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : '';
	const kind = body.kind;
	const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 2000) : '';
	const end = typeof body.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.end) && !isNaN(Date.parse(body.end)) ? body.end : null;
	if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return reply(400, { error: 'invalid-email' });
	if (kind !== 'ordinary' && kind !== 'extraordinary') return reply(400, { error: 'invalid-kind' });
	if (kind === 'extraordinary' && !reason) return reply(400, { error: 'reason-missing' });

	// the page sends mails to any address it is given: a few per address and hour
	const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
	const { count } = await db.from('cancellations').select('id', { count: 'exact', head: true }).eq('email', email).gte('received_at', hourAgo);
	if ((count ?? 0) >= 3) return reply(429, { error: 'rate-limited' });

	const receivedAt = new Date();
	let outcome: Outcome = 'none', endsAt: Date | null = null, subscriptionId: string | null = null;
	const notes: string[] = [];
	const found: Found[] = [];
	try {
		for (const sub of await runningSubscriptions(email)) {
			subscriptionId = sub.id;
			if (kind === 'extraordinary') {
				outcome = 'review';
				found.push({ id: sub.id, plan: planOf(sub), endsAt: null });
				continue;
			}
			const result = await endOrdinary(sub, end, receivedAt);
			endsAt = result.endsAt;
			found.push({ id: sub.id, plan: planOf(sub), endsAt: result.endsAt });
			if (result.note) notes.push(`${sub.id}: ${result.note}`);
			outcome = outcome === 'review' || result.note ? 'review' : 'done';
		}
	} catch (error) {
		console.error('cancel failed', error);
		outcome = 'review';
		notes.push(`Stripe-Fehler: ${error instanceof Error ? error.message : error}`);
	}

	const entry = { received_at: receivedAt.toISOString(), email, name: name || null, kind, reason: reason || null, requested_end: end, outcome, subscription_id: subscriptionId, ends_at: endsAt?.toISOString() ?? null };
	const { data: row, error } = await db.from('cancellations').insert(entry).select('id').single();
	// the cancellation counts once it arrived; a lost row must not hide it, the mails still go out
	if (error) console.error('cancellation not stored', error, entry);

	const summary = summaryOf({ receivedAt, email, name, kind, reason, end });
	const mailed = await mail(email, 'Deine Kündigung bei FhemNative', confirmation(summary, outcome, found));
	const abos = found.map((f) => `${f.plan} (${f.id}), endet ${f.endsAt ? dateOf(f.endsAt) : '–'}`).join('; ') || '–';
	await mail(NOTIFY, `FhemNative-Kündigung: ${outcome}`, [summary, '', `Ergebnis: ${outcome}`, `Abos: ${abos}`, ...notes, `Mail an Kunden: ${mailed ? 'ja' : 'NEIN'}`].join('\n'));
	if (mailed && row) await db.from('cancellations').update({ mailed: true }).eq('id', row.id);

	return reply(200, { receivedAt: receivedAt.toISOString(), outcome, endsAt: endsAt?.toISOString() ?? null, mailed });
});

type Found = { id: string; plan: string; endsAt: Date | null };

/** the plan's name for the mails, from the price's lookup key (supporter_month, plus_year) */
function planOf(sub: Stripe.Subscription) {
	const plan = sub.items.data[0]?.price.lookup_key?.split('_')[0];
	return plan === 'plus' ? 'Plus' : plan === 'supporter' ? 'Supporter' : plan || 'unbekannt';
}

async function runningSubscriptions(email: string): Promise<Stripe.Subscription[]> {
	const customers = await stripe.customers.list({ email, limit: 10 });
	const lists = await Promise.all(customers.data.map((c) => stripe.subscriptions.list({ customer: c.id, status: 'all', limit: 20 })));
	return lists.flatMap((l) => l.data).filter((s) => RUNNING.includes(s.status));
}

/** Ends a subscription by ordinary notice; a note means a person has to look at it. */
async function endOrdinary(sub: Stripe.Subscription, requested: string | null, now: Date): Promise<{ endsAt: Date; note?: string }> {
	const item = sub.items.data[0];
	// the period moved from the subscription to its items in newer API versions
	const periodEnd = new Date(1000 * ((item as unknown as { current_period_end?: number })?.current_period_end
		?? (sub as unknown as { current_period_end: number }).current_period_end));
	const yearly = item?.price.recurring?.interval === 'year';
	const renewed = now.getTime() - sub.start_date * 1000 >= 365 * DAY;
	const monthLater = new Date(now);
	monthLater.setMonth(monthLater.getMonth() + 1);
	const earliest = yearly && renewed && monthLater < periodEnd ? monthLater : periodEnd;

	if (requested && Date.parse(requested) > earliest.getTime() + DAY) {
		return { endsAt: earliest, note: `gewünschtes Ende ${requested} liegt nach dem frühesten Ende ${dateOf(earliest)}: von Hand einstellen` };
	}
	if (earliest === periodEnd) {
		await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true });
		return { endsAt: periodEnd };
	}
	await stripe.subscriptions.update(sub.id, { cancel_at: Math.floor(earliest.getTime() / 1000), proration_behavior: 'none' });
	return { endsAt: earliest, note: `Jahresabo nach dem ersten Jahr: endet ${dateOf(earliest)}, Rest bis ${dateOf(periodEnd)} anteilig erstatten` };
}

const berlin = { timeZone: 'Europe/Berlin' } as const;
const dateOf = (d: Date) => d.toLocaleDateString('de-DE', berlin);

function summaryOf(c: { receivedAt: Date; email: string; name: string; kind: string; reason: string; end: string | null }) {
	return [
		`Eingang: ${c.receivedAt.toLocaleString('de-DE', berlin)} Uhr`,
		'Vertrag: FhemNative-Abonnement (Supporter oder Plus)',
		`E-Mail-Adresse des Kontos: ${c.email}`,
		...(c.name ? [`Name: ${c.name}`] : []),
		`Art der Kündigung: ${c.kind === 'ordinary' ? 'ordentlich' : 'außerordentlich'}`,
		...(c.reason ? [`Grund: ${c.reason}`] : []),
		`Gewünschtes Ende: ${c.end ? dateOf(new Date(c.end)) : 'zum nächstmöglichen Zeitpunkt'}`,
	].join('\n');
}

function confirmation(summary: string, outcome: Outcome, found: Found[]) {
	const named = found.map((f) => `„${f.plan}"`).join(' und ');
	const result = outcome === 'done' && found.every((f) => f.endsAt)
		? found.map((f) => `Dein Abo „${f.plan}" endet am ${dateOf(f.endsAt!)}. Bis dahin bleibt es aktiv, danach wird nichts mehr abgebucht.`).join('\n')
		: outcome === 'none'
			? 'Zu dieser E-Mail-Adresse haben wir kein laufendes Abo gefunden. Wir prüfen deine Kündigung und melden uns bei dir.'
			: `Wir prüfen deine Kündigung${named ? ` (Abo ${named})` : ''} und teilen dir mit, zu welchem Datum dein Abo endet.`;
	return [
		'Hallo,', '',
		'wir haben deine Kündigung erhalten:', '',
		summary, '',
		result, '',
		'Falls du diese Kündigung nicht selbst abgeschickt hast, antworte bitte auf diese E-Mail.', '',
		'Slap Apps UG (haftungsbeschränkt), Ruhrstr. 3, 14612 Falkensee',
		'kontakt@slap-apps.de',
	].join('\n');
}

async function mail(to: string, subject: string, text: string): Promise<boolean> {
	const key = Deno.env.get('SENDGRID_API_KEY'), from = Deno.env.get('MAIL_FROM');
	if (!key || !from) return (console.error('mail not configured'), false);
	const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
		method: 'POST',
		headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
		body: JSON.stringify({
			personalizations: [{ to: [{ email: to }] }],
			from: { email: from, name: 'FhemNative' },
			reply_to: { email: NOTIFY },
			subject,
			content: [{ type: 'text/plain', value: text }],
		}),
	}).catch((error) => (console.error('mail failed', error), null));
	if (res && !res.ok) console.error('mail failed', res.status, await res.text());
	return !!res?.ok;
}
