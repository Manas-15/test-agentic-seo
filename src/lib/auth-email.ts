import "server-only";
import type { MailMessage } from "@/lib/email";
import { absoluteUrl, postalAddress } from "@/lib/lifecycle/config";

// The sign-in code email, as plain text and HTML, in the same layout as the other AgenticSEO emails.

const COLOR = { ink: "#111827", muted: "#4b5563", line: "#e5e7eb", primary: "#337046", codeBg: "#f4f5f7" };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function signInCodeEmail(opts: { to: string; code: string; minutes: number }): MailMessage {
  const { to, code, minutes } = opts;
  const subject = "Your AgenticSEO sign-in code";
  const address = postalAddress();
  const intro = `Use this code to sign in to AgenticSEO. It works for ${minutes} minutes.`;
  const ignore = "If you did not ask for this code, you can ignore this email. Nobody can sign in without it.";

  const text = [
    "AgenticSEO",
    "",
    "Your sign-in code",
    "",
    intro,
    "",
    `Code: ${code}`,
    "",
    ignore,
    "",
    "---",
    "This is a security email for your AgenticSEO account. It is not a marketing email.",
    ...(address ? [address] : []),
  ].join("\n");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:${COLOR.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Your sign-in code is ${esc(code)}. It works for ${minutes} minutes.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px">
<tr><td style="padding:28px 28px 8px;font-size:15px">
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 8px"><tr>
<td style="padding-right:8px;vertical-align:middle"><img src="${esc(absoluteUrl("/email-logo.png"))}" width="24" height="24" alt="AgenticSEO logo" style="display:block;width:24px;height:24px;border:0"></td>
<td style="vertical-align:middle;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.muted}">AgenticSEO</td>
</tr></table>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">Your sign-in code</h1>
<p style="margin:0 0 20px;line-height:1.55;color:${COLOR.muted}">${esc(intro)}</p>
<div style="margin:0 0 20px;padding:18px 16px;background:${COLOR.codeBg};border:1px solid ${COLOR.line};border-radius:8px;text-align:center">
<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.muted};margin:0 0 8px">Sign-in code</div>
<div style="font-size:32px;font-weight:bold;letter-spacing:.2em;color:${COLOR.ink};font-family:'Courier New',Courier,monospace">${esc(code)}</div>
</div>
<p style="margin:0 0 20px;line-height:1.55;color:${COLOR.muted}">${esc(ignore)}</p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLOR.line};font-size:12px;color:${COLOR.muted}">
<p style="margin:0 0 6px">This is a security email for your AgenticSEO account. It is not a marketing email.</p>
${address ? `<p style="margin:0 0 6px">${esc(address)}</p>` : ""}
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { to, subject, text, html };
}
