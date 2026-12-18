import "server-only";

// Transactional email. Pick one provider with EMAIL_PROVIDER: resend (default), brevo or sendgrid.
// Each provider needs its own API key, and EMAIL_FROM must be an address verified with that provider.
export type EmailProvider = "resend" | "brevo" | "sendgrid";

const KEY_VARS: Record<EmailProvider, string> = {
  resend: "RESEND_API_KEY",
  brevo: "BREVO_API_KEY",
  sendgrid: "SENDGRID_API_KEY",
};

export function emailProvider(): EmailProvider {
  const p = (process.env.EMAIL_PROVIDER ?? "").trim().toLowerCase();
  if (p === "brevo" || p === "sendgrid" || p === "resend") return p;
  return "resend";
}

/** True when the chosen provider has its key and a sender address are set. */
export function emailConfigured() {
  const key = process.env[KEY_VARS[emailProvider()]];
  return Boolean(key && process.env.EMAIL_FROM);
}

/** Parses "Name <address@example.com>" into its parts. */
function parseFrom(from: string) {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, ""), email: m[2] } : { name: "", email: from.trim() };
}

async function send(url: string, init: RequestInit, label: string): Promise<Response> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${label} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res;
}

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML part. The plain text is always sent too. */
  html?: string;
  /** Extra headers, for example List-Unsubscribe. */
  headers?: Record<string, string>;
};

/** Sends an email through the configured provider. Returns the provider's message id when it gives one. */
export async function sendMail(msg: MailMessage): Promise<{ messageId?: string }> {
  const provider = emailProvider();
  const key = process.env[KEY_VARS[provider]];
  const from = process.env.EMAIL_FROM ?? "";
  if (!key || !from) throw new Error("Email is not set up. Set EMAIL_PROVIDER, its API key and EMAIL_FROM.");
  const { to, subject, text, html, headers } = msg;

  if (provider === "resend") {
    const res = await send(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text, ...(html ? { html } : {}), ...(headers ? { headers } : {}) }),
      },
      "Resend",
    );
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return { messageId: body.id };
  }

  const sender = parseFrom(from);
  if (provider === "brevo") {
    const res = await send(
      "https://api.brevo.com/v3/smtp/email",
      {
        method: "POST",
        headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject,
          textContent: text,
          ...(html ? { htmlContent: html } : {}),
          ...(headers ? { headers } : {}),
        }),
      },
      "Brevo",
    );
    const body = (await res.json().catch(() => ({}))) as { messageId?: string };
    return { messageId: body.messageId };
  }

  const res = await send(
    "https://api.sendgrid.com/v3/mail/send",
    {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: sender.name ? { email: sender.email, name: sender.name } : { email: sender.email },
        subject,
        content: [
          { type: "text/plain", value: text },
          ...(html ? [{ type: "text/html", value: html }] : []),
        ],
        ...(headers ? { headers } : {}),
      }),
    },
    "SendGrid",
  );
  return { messageId: res.headers.get("x-message-id") ?? undefined };
}

/** Sends a plain-text email through the configured provider. */
export async function sendEmail(to: string, subject: string, text: string) {
  await sendMail({ to, subject, text });
}
