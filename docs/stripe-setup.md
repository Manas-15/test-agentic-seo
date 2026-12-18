# Stripe setup

For the admin. The code reads everything from environment variables. Keys never go into the code or the repository.

## 1. Environment variables

Set these where the app runs (for example in `.env.local` or the hosting dashboard):

| Variable | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | The secret key (starts with `sk_`). Use `sk_test_...` while testing. |
| `STRIPE_WEBHOOK_SECRET` | The signing secret of the webhook endpoint (starts with `whsec_`). |
| `STRIPE_STARTER_PRICE_ID` | The ID of the recurring monthly $49 price for Starter (starts with `price_`). |
| `STRIPE_PRO_PRICE_ID` | The ID of the recurring monthly $69 price for Pro (starts with `price_`). |

## 2. Products and prices

In the Stripe dashboard, create two products, each with one recurring price:

| Product | Price | Credits per month (set in `src/lib/credits.ts`) |
|---|---|---|
| AgenticSEO Starter | $49.00 per month | 150 |
| AgenticSEO Pro | $69.00 per month | 300 |

- Currency: US dollars. Billing period: monthly. Pricing model: **Standard**, quantity 1 (a flat price per account, not per site).
- Tax behavior: **Exclusive** (prices are shown before tax).
- Copy the price IDs into `STRIPE_STARTER_PRICE_ID` and `STRIPE_PRO_PRICE_ID`.

The Free plan has no Stripe product. New accounts get 50 credits that expire 7 days after sign-up (`users.credits_expire_at`). A paid month clears the expiry.

## How credits renew

Each time a subscription payment succeeds (`invoice.paid` for a new subscription or a monthly renewal), the account's balance is set to the plan's credits. Unused credits do not roll over. Prorations from a plan change do not reset credits. An upgrade adds the extra credits straight away, and a downgrade keeps this month's credits until the next renewal. Every change is in the `credit_transactions` table and in the Credit history on **Account > Plan and usage**.

## 3. Taxes

- Turn on **Stripe Tax** in the dashboard. Checkout then calculates tax from the customer's billing address.
- Register with each tax authority where Stripe Tax says you must collect. Start with California, where the company is based. Stripe lists the rules for each state.
- Whether software subscriptions are taxable differs by state and by country. Ask your accountant to confirm the rules for each place you sell, before you turn on collection.
- For EU customers, VAT rules apply separately. Ask your accountant whether to register for VAT or use the EU OSS scheme.

## 4. Webhook

Add an endpoint in the dashboard:

- URL: `https://<your-domain>/api/stripe/webhook`
- Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
- Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.

## 5. Billing portal

In **Settings > Billing portal**, turn on: update payment method, view invoices, and cancel subscriptions. The app links customers there from **Account > Plan and usage**. Allow switching between the Starter and Pro prices there if you want portal plan changes.

## 6. Refunds

Refunds for the first payment (14 days) are made from the Stripe dashboard, on the payment. A refund does not change the subscription, so the site stays unlocked until the subscription is canceled or a payment fails.

## 7. Database

The migration `drizzle/0024_stripe_billing.sql` adds three columns to `users`: `stripe_customer_id`, `stripe_subscription_id` and `subscription_status`. The migration `drizzle/0027_credits_expiry.sql` adds `users.credits_expire_at`. The migration `drizzle/0026_credits.sql` adds `users.credits` (default 50) and the `credit_transactions` table, and moves existing per-site customers to Pro with 300 credits. Run the usual migration step before starting the app.
