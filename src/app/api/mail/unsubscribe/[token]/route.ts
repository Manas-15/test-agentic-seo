import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Unsubscribe from the email this link came in. GET shows a confirmation page (the link in the email). POST is the
// one-click unsubscribe that mail apps send for the List-Unsubscribe-Post header. A tips email turns off the "tips"
// preference, a digest turns off the "digest" preference. The welcome email and the account's other emails are not changed.
async function turnOff(token: string): Promise<"tips" | "digest" | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const db = await getDb();
  const [send] = await db
    .select({ userId: schema.emailSends.userId, kind: schema.emailSends.kind })
    .from(schema.emailSends)
    .where(eq(schema.emailSends.token, token))
    .limit(1);
  if (!send || send.kind === "transactional") return null;
  const which = send.kind === "digest" ? "digest" : "tips";
  const [user] = await db.select({ notifications: schema.users.notifications }).from(schema.users).where(eq(schema.users.id, send.userId)).limit(1);
  if (!user) return null;
  await db
    .update(schema.users)
    .set({ notifications: { ...user.notifications, [which]: false } })
    .where(eq(schema.users.id, send.userId));
  return which;
}

const page = (title: string, message: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:48px 16px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111827;text-align:center">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:8px;padding:28px">
<h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
<p style="margin:0;line-height:1.55">${message}</p>
</div></body></html>`;

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const which = await turnOff(token);
  const body = which
    ? which === "digest"
      ? page("You are unsubscribed", "You will not get the account digest. You may still get the welcome email and account emails. You can turn the digest back on in Settings > Notifications.")
      : page("You are unsubscribed", "You will not get the getting-started tips. You may still get the welcome email and account emails. You can turn tips back on in Settings > Notifications.")
    : page("This link is not valid", "The unsubscribe link is not valid or has expired. Change your emails in Settings > Notifications.");
  return new Response(body, { status: which ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const which = await turnOff(token);
  return new Response(which ? "Unsubscribed" : "Not found", { status: which ? 200 : 404, headers: { "cache-control": "no-store" } });
}
