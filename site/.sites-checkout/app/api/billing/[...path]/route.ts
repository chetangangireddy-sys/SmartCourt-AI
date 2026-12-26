import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { verifyStripeWebhookSignature } from '../../../../lib/auth-crypto';
import { ensureD1Schema, getQuotaForUser } from '../../../../lib/d1-schema';

export const dynamic = 'force-dynamic';

const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

function stripeConfig() {
  const e = env as unknown as Record<string, string | undefined>;
  const secretKey = e.STRIPE_SECRET_KEY || '';
  const webhookSecret = e.STRIPE_WEBHOOK_SECRET || '';
  const testPriceId = e.STRIPE_TEST_PRICE_ID || '';
  const liveEnabled = e.LIVE_CHECKOUT_ENABLED === 'true';
  const mode = !secretKey
    ? 'unconfigured'
    : secretKey.startsWith('sk_live_')
      ? 'live'
      : 'test';
  return { secretKey, webhookSecret, testPriceId, liveEnabled, mode };
}

async function stripeFormPost(
  path: string,
  secretKey: string,
  params: Record<string, string>
): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params).toString(),
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

async function handle(request: Request) {
  const db = env.DB;
  if (!db) return json({ error: 'Database unavailable.' }, 503);
  const url = new URL(request.url);
  const path = url.pathname.split('/api/billing/')[1]?.split('/').filter(Boolean) || [];

  try {
    await ensureD1Schema(db);

    // 1. Raw-body Stripe webhook (no Origin check; verified via Stripe-Signature HMAC-SHA256)
    if (path[0] === 'webhook' && request.method === 'POST') {
      const cfg = stripeConfig();
      const rawBody = await request.text();
      const sigHeader = request.headers.get('stripe-signature');
      const check = await verifyStripeWebhookSignature(rawBody, sigHeader, cfg.webhookSecret);
      if (!check.valid) {
        return json({ error: check.reason || 'Invalid webhook signature.' }, 400);
      }

      const event = JSON.parse(rawBody) as {
        id: string;
        type: string;
        data?: { object?: any };
      };
      if (!event?.id || !event?.type) {
        return json({ error: 'Malformed webhook event.' }, 400);
      }

      // Strict idempotency guard for retries & duplicate deliveries
      const seen = await db
        .prepare('SELECT event_id FROM billing_events WHERE event_id = ?')
        .bind(event.id)
        .first<{ event_id: string }>();
      if (seen) {
        return json({ received: true, duplicate: true });
      }

      const obj = event.data?.object || {};
      const accountId =
        obj.client_reference_id || obj.metadata?.account_id || null;

      if (event.type === 'checkout.session.completed' && accountId) {
        await db
          .prepare(
            "UPDATE player_accounts SET plan_tier = 'individual_monthly', subscription_status = 'active', stripe_customer_id = COALESCE(?, stripe_customer_id), stripe_subscription_id = COALESCE(?, stripe_subscription_id) WHERE id = ?"
          )
          .bind(obj.customer || null, obj.subscription || null, accountId)
          .run();
      } else if (
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted'
      ) {
        const status =
          event.type === 'customer.subscription.deleted'
            ? 'canceled'
            : String(obj.status || 'active');
        const periodEnd = obj.current_period_end
          ? new Date(Number(obj.current_period_end) * 1000).toISOString()
          : null;
        await db
          .prepare(
            'UPDATE player_accounts SET subscription_status = ?, current_period_end = COALESCE(?, current_period_end) WHERE stripe_subscription_id = ? OR stripe_customer_id = ?'
          )
          .bind(status, periodEnd, obj.id || '', obj.customer || '')
          .run();
      } else if (event.type === 'invoice.payment_failed') {
        await db
          .prepare(
            "UPDATE player_accounts SET subscription_status = 'past_due' WHERE stripe_customer_id = ?"
          )
          .bind(obj.customer || '')
          .run();
      } else if (event.type === 'charge.refunded') {
        await db
          .prepare(
            "UPDATE player_accounts SET subscription_status = 'canceled', plan_tier = 'trial' WHERE stripe_customer_id = ?"
          )
          .bind(obj.customer || '')
          .run();
      }

      await db
        .prepare(
          'INSERT INTO billing_events (event_id, event_type, account_id, created_at) VALUES (?, ?, ?, ?)'
        )
        .bind(event.id, event.type, accountId, new Date().toISOString())
        .run();

      return json({ received: true, duplicate: false });
    }

    if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
      return json({ error: 'This request must come from SmartCourt.' }, 403);
    }

    const user = await getChatGPTUser();
    const cfg = stripeConfig();

    if (path[0] === 'status' && request.method === 'GET') {
      const quota = user
        ? await getQuotaForUser(db, user.userId, user.accountId)
        : null;
      return json({
        stripeMode: cfg.mode,
        liveChargingEnabled: cfg.liveEnabled,
        checkoutConfigured: Boolean(cfg.secretKey && cfg.testPriceId),
        webhookConfigured: Boolean(cfg.webhookSecret),
        signedInAccount: Boolean(user?.accountId),
        quota,
      });
    }

    if (!user || !user.accountId) {
      return json({ error: 'Create or sign in to a player account before starting billing.' }, 401);
    }

    if (path[0] === 'checkout' && request.method === 'POST') {
      if (cfg.mode === 'live' && !cfg.liveEnabled) {
        return json(
          { error: 'Live charging is disabled until the guardian account owner approves launch.' },
          403
        );
      }
      if (!cfg.secretKey || !cfg.testPriceId) {
        return json(
          {
            error:
              'Stripe test checkout is not configured yet. Add STRIPE_SECRET_KEY (sk_test_...), STRIPE_TEST_PRICE_ID, and STRIPE_WEBHOOK_SECRET to enable sandbox billing.',
            missing: [
              ...(!cfg.secretKey ? ['STRIPE_SECRET_KEY'] : []),
              ...(!cfg.testPriceId ? ['STRIPE_TEST_PRICE_ID'] : []),
              ...(!cfg.webhookSecret ? ['STRIPE_WEBHOOK_SECRET'] : []),
            ],
          },
          503
        );
      }
      const acct = await db
        .prepare('SELECT id, email, stripe_customer_id FROM player_accounts WHERE id = ?')
        .bind(user.accountId)
        .first<{ id: string; email: string; stripe_customer_id: string | null }>();
      if (!acct) return json({ error: 'Account not found.' }, 404);

      const params: Record<string, string> = {
        mode: 'subscription',
        'line_items[0][price]': cfg.testPriceId,
        'line_items[0][quantity]': '1',
        success_url: `${url.origin}/app?checkout=success`,
        cancel_url: `${url.origin}/plans?checkout=cancelled`,
        client_reference_id: acct.id,
        'metadata[account_id]': acct.id,
      };
      if (acct.stripe_customer_id) params.customer = acct.stripe_customer_id;
      else params.customer_email = acct.email;

      const res = await stripeFormPost('/checkout/sessions', cfg.secretKey, params);
      if (!res.ok) {
        return json({ error: res.data?.error?.message || 'Could not start Stripe checkout.' }, 502);
      }
      return json({ url: res.data.url });
    }

    if (path[0] === 'portal' && request.method === 'POST') {
      if (!cfg.secretKey) {
        return json({ error: 'Stripe portal is unavailable until configured.' }, 503);
      }
      const acct = await db
        .prepare('SELECT stripe_customer_id FROM player_accounts WHERE id = ?')
        .bind(user.accountId)
        .first<{ stripe_customer_id: string | null }>();
      if (!acct?.stripe_customer_id) {
        return json({ error: 'No Stripe subscription is linked to this account yet.' }, 400);
      }
      const res = await stripeFormPost('/billing_portal/sessions', cfg.secretKey, {
        customer: acct.stripe_customer_id,
        return_url: `${url.origin}/plans`,
      });
      if (!res.ok) {
        return json({ error: res.data?.error?.message || 'Could not open billing portal.' }, 502);
      }
      return json({ url: res.data.url });
    }

    return json({ error: 'Billing endpoint unavailable.' }, 404);
  } catch (err) {
    console.error('Billing error', err instanceof Error ? err.message : 'Unknown');
    return json({ error: 'Billing request failed.' }, 500);
  }
}

export const GET = handle;
export const POST = handle;
