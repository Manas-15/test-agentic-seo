import "server-only";
import crypto from "node:crypto";
import { signParts } from "@/lib/crypto";
import { MARKETING_URL } from "@/lib/company";

const PURPOSE = "newsletter-unsubscribe";

/**
 * The unsubscribe link for one subscriber, for use in an issue. It is built from the subscriber's id and a signature, so
 * a link from an older issue keeps working. The link only unsubscribes; it does not show any personal data.
 */
export function newsletterUnsubscribeLink(subscriberId: string): string {
  return `${MARKETING_URL}/newsletter/unsubscribe?token=${subscriberId}.${signParts(PURPOSE, subscriberId)}`;
}

/** Returns the subscriber id from an unsubscribe token, or null if the signature does not match. */
export function readNewsletterUnsubscribeToken(token: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signParts(PURPOSE, id);
  if (!/^[A-Za-z0-9_-]+$/.test(sig) || sig.length !== expected.length) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? id : null;
}
