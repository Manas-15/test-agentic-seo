import "server-only";
import type { MailMessage } from "@/lib/email";
import { absoluteUrl, postalAddress } from "@/lib/lifecycle/config";

// One template for the one-off emails (support, password reset, waitlist, newsletter, admin notices), in the same
// layout as the other AgenticSEO emails: logo and AGENTICSEO label, heading, paragraphs, an optional green button,
// footer lines, and the postal address when one is set. Every user-supplied value is escaped.

const COLOR = { ink: "#111827", muted: "#4b5563", line: "#e5e7eb", primary: "#337046" };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type BrandedEmail = {
  to: string;
  subject: string;
  heading: string;
  /** Each item is a paragraph. A line break inside an item is kept. */
  paragraphs: string[];
  button?: { label: string; href: string };
  /** Plain footer lines, such as "If you did not ask for this, ignore this email." */
  footer?: string[];
  /** Footer lines that end in a link, such as an unsubscribe link. */
  footerLinks?: { label: string; href: string }[];
  headers?: Record<string, string>;
};

export function brandedEmail(opts: BrandedEmail): MailMessage {
  const { to, subject, heading, paragraphs, button, footer = [], footerLinks = [], headers } = opts;
  const address = postalAddress();

  const paragraphHtml = paragraphs
    .map((p) => `<p style="margin:0 0 16px;line-height:1.55;color:${COLOR.muted}">${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
  const buttonHtml = button
    ? `<p style="margin:20px 0 8px"><a href="${esc(button.href)}" style="display:inline-block;background:${COLOR.primary};color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:6px;font-weight:bold">${esc(button.label)}</a></p>
<p style="margin:0 0 20px;font-size:12px;color:${COLOR.muted}">If the button does not work, copy this link into your browser: ${esc(button.href)}</p>`
    : "";
  const footerHtml = [
    ...footer.map((l) => `<p style="margin:0 0 6px">${esc(l)}</p>`),
    ...footerLinks.map((l) => `<p style="margin:0 0 6px">${esc(l.label)} <a href="${esc(l.href)}" style="color:${COLOR.muted}">${esc(l.href)}</a></p>`),
    `<p style="margin:0 0 6px">You get this email because you have an AgenticSEO account or a request with AgenticSEO.</p>`,
    ...(address ? [`<p style="margin:0 0 6px">${esc(address)}</p>`] : []),
  ].join("");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:${COLOR.ink}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px">
<tr><td style="padding:28px 28px 8px;font-size:15px">
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 8px"><tr>
<td style="padding-right:8px;vertical-align:middle"><img src="${esc(absoluteUrl("/email-logo.png"))}" width="24" height="24" alt="AgenticSEO logo" style="display:block;width:24px;height:24px;border:0"></td>
<td style="vertical-align:middle;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.muted}">AgenticSEO</td>
</tr></table>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">${esc(heading)}</h1>
${paragraphHtml}
${buttonHtml}
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLOR.line};font-size:12px;color:${COLOR.muted}">${footerHtml}</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    heading,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(button ? [`${button.label}: ${button.href}`, ""] : []),
    "---",
    ...footer,
    ...footerLinks.map((l) => `${l.label} ${l.href}`),
    "You get this email because you have an AgenticSEO account or a request with AgenticSEO.",
    ...(address ? [address] : []),
  ].join("\n");

  return { to, subject, text, html, ...(headers ? { headers } : {}) };
}
