import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Tracking pixel. Every onboarding email loads this 1x1 image, and each load is recorded as an open.
// Public on purpose: mail apps fetch it. The token is random and carries no personal data.
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
    const db = await getDb();
    const [send] = await db.select({ id: schema.emailSends.id }).from(schema.emailSends).where(eq(schema.emailSends.token, token)).limit(1);
    if (send) await db.insert(schema.emailEvents).values({ sendId: send.id, type: "open" });
  }
  return new Response(new Uint8Array(PIXEL), {
    headers: { "content-type": "image/gif", "cache-control": "no-store, max-age=0" },
  });
}
