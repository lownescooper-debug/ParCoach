// Par Coach Backend — Stripe Webhook Handler

import { FastifyInstance } from 'fastify';
import Stripe from 'stripe';
import { v4 as uuid } from 'uuid';
import { config } from '../config.js';
import { queryOne, execute } from '../lib/teamDb.js';

let stripe: Stripe | null = null;

function getStripe(): Stripe {
  if (!stripe) {
    stripe = new Stripe(config.stripe.secretKey || 'sk_test_dummy', {
      apiVersion: '2025-06-30.acacia' as any,
    });
  }
  return stripe;
}

interface SubRow {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  plan: string;
}

export function registerWebhookRoutes(app: FastifyInstance): void {
  // POST /api/webhooks/stripe
  // Uses rawBody for Stripe signature verification when webhook secret is configured
  app.post('/api/webhooks/stripe', {
    config: { rawBody: true },
  }, async (request, reply) => {
    const sig = request.headers['stripe-signature'] as string;
    const webhookSecret = config.stripe.webhookSecret;

    let event: any;

    if (sig && webhookSecret) {
      // Verify Stripe signature using raw body
      try {
        const rawBody = (request as any).rawBody as string;
        event = getStripe().webhooks.constructEvent(
          rawBody || JSON.stringify(request.body),
          sig,
          webhookSecret
        );
      } catch (err: any) {
        reply.status(400).send({ error: `Webhook signature verification failed: ${err.message}` });
        return;
      }
    } else {
      // No webhook secret configured — accept the parsed body directly
      event = request.body as any;
      if (!event || !event.type) {
        reply.status(400).send({ error: 'Missing event payload' });
        return;
      }
    }

    try {
      await handleStripeEvent(event);
    } catch (err: any) {
      console.error(`Webhook error:`, err.message);
      reply.status(500).send({ error: 'Internal webhook error' });
      return;
    }

    reply.send({ received: true });
  });

  // GET /api/webhooks/stripe/test — test endpoint (dev only)
  app.get('/api/webhooks/stripe/test', async (_request, reply) => {
    reply.send({
      stripe_configured: !!config.stripe.secretKey,
      webhook_secret_configured: !!config.stripe.webhookSecret,
    });
  });
}

async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  console.log(`📨 Stripe webhook: ${event.type}`);

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      await handleCheckoutCompleted(session);
      break;
    }
    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription;
      await handleSubscriptionDeleted(subscription);
      break;
    }
    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription;
      await handleSubscriptionUpdated(subscription);
      break;
    }
    default:
      console.log(`  Unhandled event type: ${event.type}`);
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const customerId = session.customer as string;
  const subscriptionId = session.subscription as string;
  const clientReferenceId = session.client_reference_id;
  const metadata = (session.metadata || {}) as Record<string, string>;
  const userId = clientReferenceId || metadata.user_id;

  if (!userId) {
    console.log('  No user_id in session — skipping subscription activation');
    return;
  }

  let plan = 'monthly';
  let currentPeriodEnd = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

  if (subscriptionId && config.stripe.secretKey) {
    try {
      const sub = await getStripe().subscriptions.retrieve(subscriptionId);
      plan = sub.items.data[0]?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly';
      currentPeriodEnd = new Date((sub as any).current_period_end * 1000).toISOString();
    } catch (err) {
      console.log('  Could not retrieve subscription details, using defaults');
    }
  }

  const existing = queryOne<SubRow>(
    `SELECT id FROM subscriptions WHERE user_id = '${userId}'`
  );

  if (existing) {
    execute(
      `UPDATE subscriptions SET
         stripe_customer_id = ${customerId ? `'${customerId}'` : 'NULL'},
         stripe_subscription_id = ${subscriptionId ? `'${subscriptionId}'` : 'NULL'},
         status = 'active',
         plan = '${plan}',
         current_period_end = '${currentPeriodEnd}',
         updated_at = datetime('now')
       WHERE user_id = '${userId}'`
    );
  } else {
    const id = uuid();
    execute(
      `INSERT INTO subscriptions (id, user_id, stripe_customer_id, stripe_subscription_id, status, plan, current_period_start, current_period_end)
       VALUES ('${id}', '${userId}',
         ${customerId ? `'${customerId}'` : 'NULL'},
         ${subscriptionId ? `'${subscriptionId}'` : 'NULL'},
         'active', '${plan}',
         datetime('now'), '${currentPeriodEnd}')`
    );
  }

  execute(
    `UPDATE users SET is_premium = 1, updated_at = datetime('now') WHERE id = '${userId}'`
  );

  console.log(`  ✅ Premium activated for user ${userId} (${plan})`);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
  const stripeSubId = subscription.id;
  const customerId = subscription.customer as string;

  let userId: string | null = null;

  const sub = queryOne<SubRow>(
    `SELECT * FROM subscriptions WHERE stripe_subscription_id = '${stripeSubId}'`
  );
  if (sub) {
    userId = sub.user_id;
  } else if (customerId) {
    const subByCust = queryOne<SubRow>(
      `SELECT * FROM subscriptions WHERE stripe_customer_id = '${customerId}'`
    );
    if (subByCust) userId = subByCust.user_id;
  }

  if (userId) {
    execute(
      `UPDATE subscriptions SET status = 'canceled', updated_at = datetime('now') WHERE user_id = '${userId}'`
    );
    execute(
      `UPDATE users SET is_premium = 0, updated_at = datetime('now') WHERE id = '${userId}'`
    );
    console.log(`  ❌ Premium canceled for user ${userId}`);
  } else {
    console.log(`  Could not find user for subscription ${stripeSubId}`);
  }
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
  const stripeSubId = subscription.id;
  const status = subscription.status;
  const currentPeriodEnd = new Date((subscription as any).current_period_end * 1000).toISOString();

  let mappedStatus: string;
  switch (status) {
    case 'active':
    case 'trialing':
      mappedStatus = 'active';
      break;
    case 'past_due':
    case 'unpaid':
      mappedStatus = 'past_due';
      break;
    case 'canceled':
    case 'incomplete_expired':
      mappedStatus = 'canceled';
      break;
    default:
      mappedStatus = status;
  }

  const sub = queryOne<SubRow>(
    `SELECT * FROM subscriptions WHERE stripe_subscription_id = '${stripeSubId}'`
  );

  if (sub) {
    execute(
      `UPDATE subscriptions SET
         status = '${mappedStatus}',
         current_period_end = '${currentPeriodEnd}',
         updated_at = datetime('now')
       WHERE stripe_subscription_id = '${stripeSubId}'`
    );

    const isActive = mappedStatus === 'active';
    execute(
      `UPDATE users SET is_premium = ${isActive ? 1 : 0}, updated_at = datetime('now') WHERE id = '${sub.user_id}'`
    );

    console.log(`  🔄 Subscription updated for user ${sub.user_id}: ${mappedStatus}`);
  } else {
    console.log(`  Could not find subscription ${stripeSubId}`);
  }
}