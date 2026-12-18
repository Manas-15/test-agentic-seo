import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { signParts } from "@/lib/crypto";
import { absoluteUrl } from "@/lib/lifecycle/config";

// Click tracking. The link carries the target (u) and a signature made with APP_SECRET (s). A link we did not make
// has no valid signature and goes nowhere, so this cannot be used as an open redirect.
function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const url = new URL(req.url);
  const target = url.searchParams.get("u") ?? "";
  const sig = url.searchParams.get("s") ?? "";
  const valid = /^[A-Za-z0-9_-]{20,64}$/.test(token) && /^https?:\/\//.test(target) && same(sig, signParts(token, target));
  if (!valid) return Response.redirect(absoluteUrl("/"), 302);

  const db = await getDb();
  const [send] = await db.select({ id: schema.emailSends.id }).from(schema.emailSends).where(eq(schema.emailSends.token, token)).limit(1);
  if (send) await db.insert(schema.emailEvents).values({ sendId: send.id, type: "click", url: target });
  return Response.redirect(target, 302);
}
