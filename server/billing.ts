/**
 * Plans and payments. Prices live here, on the server: the browser only
 * names a plan, it never sends an amount.
 *
 * Stripe: Checkout Session (REST) → webhook `checkout.session.completed`
 * (signature checked with STRIPE_WEBHOOK_SECRET) → credits added once.
 * PayPal: Orders v2 → the buyer approves on PayPal → returns to
 * /api/paypal/return → the order is captured here → credits added once.
 * Both are off until their keys are set in the host's environment.
 */
import crypto from 'node:crypto';

export interface Plan { id: string; name: string; nameHe: string; credits: number; amountCents: number; currency: string }

export const PLANS: Record<string, Plan> = {
  single: { id: 'single', name: 'Single Sefer — 1 book credit', nameHe: 'ספר יחיד — קרדיט לספר אחד', credits: 1, amountCents: 14900, currency: 'usd' },
  bundle: { id: 'bundle', name: 'Multi-Sefer Bundle — 5 book credits', nameHe: 'חבילת 5 ספרים — 5 קרדיטים', credits: 5, amountCents: 49900, currency: 'usd' },
};

const env = (k: string) => (process.env[k] ?? '').trim();

export const stripeConfigured = () => !!env('STRIPE_SECRET_KEY');
export const stripeWebhookConfigured = () => !!env('STRIPE_WEBHOOK_SECRET');
export const stripeMode = () => (env('STRIPE_SECRET_KEY').startsWith('sk_live') ? 'live' : env('STRIPE_SECRET_KEY') ? 'test' : 'off');
export const paypalConfigured = () => !!(env('PAYPAL_CLIENT_ID') && env('PAYPAL_CLIENT_SECRET'));
export const paypalMode = () => (paypalConfigured() ? (env('PAYPAL_ENV') === 'live' ? 'live' : 'sandbox') : 'off');
const paypalBase = () => (env('PAYPAL_ENV') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');

// ───────────── Stripe ─────────────

function form(obj: Record<string, string | number>) {
  return Object.entries(obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
}

export async function stripeCreateCheckout(plan: Plan, user: { id: string; email: string }, siteUrl: string) {
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form({
      mode: 'payment',
      success_url: `${siteUrl}/app/?paid=stripe`,
      cancel_url: `${siteUrl}/#pricing`,
      client_reference_id: user.id,
      customer_email: user.email,
      'metadata[user_id]': user.id,
      'metadata[plan]': plan.id,
      'payment_intent_data[metadata][user_id]': user.id,
      'payment_intent_data[metadata][plan]': plan.id,
      'line_items[0][quantity]': 1,
      'line_items[0][price_data][currency]': plan.currency,
      'line_items[0][price_data][unit_amount]': plan.amountCents,
      'line_items[0][price_data][product_data][name]': `Tzurat HaDaf — ${plan.name}`,
    }),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) throw new Error(body?.error?.message || `Stripe error ${res.status}`);
  return { url: body.url as string, id: body.id as string };
}

/** Checks the Stripe-Signature header (v1 HMAC-SHA256, 5-minute tolerance). */
export function stripeVerifySignature(rawBody: Buffer, header: string | undefined, secret = env('STRIPE_WEBHOOK_SECRET'), now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]).filter(p => p.length === 2).map(([k, v]) => [k.trim(), v]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody.toString('utf8')}`).digest('hex');
  const sigs = header.split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3));
  return sigs.some(s => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

// ───────────── PayPal ─────────────

async function paypalToken() {
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`PayPal login failed (${res.status})`);
  return body.access_token as string;
}

export async function paypalCreateOrder(plan: Plan, user: { id: string }, siteUrl: string) {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}/v2/checkout/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: plan.id,
        custom_id: `${user.id}:${plan.id}`,
        description: `Tzurat HaDaf — ${plan.name}`,
        amount: { currency_code: plan.currency.toUpperCase(), value: (plan.amountCents / 100).toFixed(2) },
      }],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'Tzurat HaDaf',
            user_action: 'PAY_NOW',
            shipping_preference: 'NO_SHIPPING',
            return_url: `${siteUrl}/api/paypal/return`,
            cancel_url: `${siteUrl}/#pricing`,
          },
        },
      },
    }),
  });
  const body: any = await res.json().catch(() => ({}));
  const link = (body.links ?? []).find((l: any) => l.rel === 'payer-action' || l.rel === 'approve');
  if (!res.ok || !link) throw new Error(body?.message || `PayPal error ${res.status}`);
  return { url: link.href as string, id: body.id as string };
}

/** Captures an approved order (or reads it, if it was already captured). */
export async function paypalCapture(orderId: string) {
  const token = await paypalToken();
  const id = encodeURIComponent(orderId);
  let res = await fetch(`${paypalBase()}/v2/checkout/orders/${id}/capture`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  let body: any = await res.json().catch(() => ({}));
  if (!res.ok && JSON.stringify(body).includes('ORDER_ALREADY_CAPTURED')) {
    res = await fetch(`${paypalBase()}/v2/checkout/orders/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    body = await res.json().catch(() => ({}));
  }
  if (!res.ok) throw new Error(body?.message || `PayPal capture failed (${res.status})`);
  const unit = body.purchase_units?.[0] ?? {};
  const capture = unit.payments?.captures?.[0];
  return {
    status: String(body.status ?? ''),
    customId: String(unit.custom_id ?? capture?.custom_id ?? ''),
    amountValue: String(capture?.amount?.value ?? unit.amount?.value ?? ''),
    currency: String(capture?.amount?.currency_code ?? unit.amount?.currency_code ?? ''),
    captureId: String(capture?.id ?? ''),
    payerEmail: String(body.payer?.email_address ?? ''),
  };
}
