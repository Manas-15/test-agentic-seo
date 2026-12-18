import { getDb } from "@/db";
import { applyStripeEvent, getStripe } from "@/lib/billing/stripe";

// Stripe calls this URL when a payment or subscription changes. Every request must carry a valid signature.
export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) return new Response("Not set up", { status: 400 });

  const body = await req.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  await applyStripeEvent(await getDb(), event);
  return new Response("ok", { status: 200 });
}
