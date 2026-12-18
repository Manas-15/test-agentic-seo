"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { billingPortalUrl, startCheckout, startTopupCheckout } from "@/lib/billing/stripe";
import { isPaidPlan } from "@/lib/credits";

/** Redirects to the Stripe page. When Stripe refuses, the reason goes to the server log and the person returns to the plan page with a message, not a crash. */
async function toStripe(url: () => Promise<string>) {
  let to: string | null = null;
  try {
    to = await url();
  } catch (e) {
    console.error("[billing] Stripe call failed:", (e as Error).message);
  }
  redirect(to ?? "/account/plan?billing=failed");
}

/** Sends the account to Stripe Checkout for Starter or Pro. A live subscription changes plan in place. */
export async function startCheckoutAction(fd: FormData) {
  const user = await requireUser();
  const plan = String(fd.get("plan") ?? "");
  if (!isPaidPlan(plan)) throw new Error("Choose Starter or Pro.");
  await toStripe(async () => startCheckout(await getDb(), user.id, plan));
}

/** Sends the account to the Stripe billing portal: card, invoices and cancellation. */
export async function openBillingPortalAction() {
  const user = await requireUser();
  await toStripe(async () => billingPortalUrl(await getDb(), user.id));
}

/** Sends a Starter or Pro account to Stripe Checkout for a top-up of extra credits this week. */
export async function startTopupAction() {
  const user = await requireUser();
  await toStripe(async () => startTopupCheckout(await getDb(), user.id));
}
