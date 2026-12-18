import "server-only";
import { signParts } from "@/lib/crypto";
import type { MailMessage } from "@/lib/email";
import { postalAddress, absoluteUrl } from "./config";
import type { LifecycleEmail, TodoItem } from "./sequence";

// Builds the HTML and text of one onboarding email. Every link goes through the click endpoint, which records the
// click and then redirects. The signature stops anyone from using the endpoint as an open redirect.

export type RenderContext = { to: string; token: string };

/** A click-tracked link to an app path or an absolute address. The redirect target is signed. */
export function trackedLink(token: string, target: string) {
  const url = /^https?:\/\//.test(target) ? target : absoluteUrl(target);
  const sig = signParts(token, url);
  return `${absoluteUrl(`/api/mail/click/${token}`)}?u=${encodeURIComponent(url)}&s=${sig}`;
}

export function unsubscribeUrl(token: string) {
  return absoluteUrl(`/api/mail/unsubscribe/${token}`);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function footerText(email: LifecycleEmail, token: string) {
  const lines = [
    email.kind === "tips"
      ? "You get these tips because you created an AgenticSEO account."
      : "You get this welcome email because you created an AgenticSEO account.",
  ];
  if (email.kind === "tips") lines.push(`Stop these tips: ${unsubscribeUrl(token)}`);
  lines.push(`Email settings: ${trackedLink(token, "/account/notifications")}`);
  const address = postalAddress();
  if (address) lines.push(address);
  return lines;
}

/** The message to hand to a transport: subject, plain text, HTML and, for tips, the unsubscribe headers. */
export function renderEmail(email: LifecycleEmail, ctx: RenderContext): MailMessage {
  const { token } = ctx;
  const cta = trackedLink(token, email.cta.href);
  const pixel = absoluteUrl(`/api/mail/open/${token}`);
  const footer = footerText(email, token);

  const todoText = (t: TodoItem) => (t.href ? `${t.text} (${t.linkLabel ?? "Open"}: ${trackedLink(token, t.href)})` : t.text);

  const text = [
    email.heading,
    "",
    ...email.body.flatMap((p) => [p, ""]),
    ...(email.howTo ? [email.howTo.title, ...email.howTo.steps.map((s, i) => `${i + 1}. ${s}`), ""] : []),
    "Your to-do list",
    ...email.todo.map((t) => `[ ] ${todoText(t)}`),
    "",
    `${email.cta.label}: ${cta}`,
    "",
    "---",
    ...footer,
  ].join("\n");

  const para = (p: string) => `<p style="margin:0 0 14px;line-height:1.55">${esc(p)}</p>`;
  const todoHtml = email.todo
    .map((t) => {
      const link = t.href ? ` <a href="${esc(trackedLink(token, t.href))}" style="color:#1d4ed8">${esc(t.linkLabel ?? "Open")}</a>` : "";
      return `<li style="margin:0 0 8px;list-style:none"><span style="font-family:Arial,sans-serif">&#9744;</span> ${esc(t.text)}${link}</li>`;
    })
    .join("");
  const footerHtml = footer
    .map((line) => {
      const href = line.match(/https?:\/\/\S+/)?.[0];
      if (!href) return `<p style="margin:0 0 6px">${esc(line)}</p>`;
      const [before, after] = line.split(href);
      return `<p style="margin:0 0 6px">${esc(before)}<a href="${esc(href)}" style="color:#4b5563">${esc(href)}</a>${esc(after ?? "")}</p>`;
    })
    .join("");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(email.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(email.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px">
<tr><td style="padding:28px 28px 8px;font-size:15px">
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 8px"><tr><td style="padding-right:8px;vertical-align:middle"><img src="${esc(absoluteUrl("/email-logo.png"))}" width="24" height="24" alt="AgenticSEO logo" style="display:block;width:24px;height:24px;border:0"></td><td style="vertical-align:middle;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#4b5563">AgenticSEO</td></tr></table>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">${esc(email.heading)}</h1>
${email.body.map(para).join("\n")}
${
  email.howTo
    ? `<h2 style="font-size:16px;margin:20px 0 8px">${esc(email.howTo.title)}</h2><ol style="margin:0 0 16px;padding-left:20px;line-height:1.55">${email.howTo.steps
        .map((s) => `<li style="margin:0 0 6px">${esc(s)}</li>`)
        .join("")}</ol>`
    : ""
}
<h2 style="font-size:16px;margin:20px 0 8px">Your to-do list</h2>
<ul style="margin:0 0 20px;padding:0">${todoHtml}</ul>
<p style="margin:0 0 24px"><a href="${esc(cta)}" style="display:inline-block;background:#337046;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:6px;font-weight:bold">${esc(email.cta.label)}</a></p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#4b5563">${footerHtml}</td></tr>
</table>
</td></tr></table>
<img src="${esc(pixel)}" width="1" height="1" alt="" style="display:block;border:0">
</body></html>`;

  const headers: Record<string, string> =
    email.kind === "tips"
      ? { "List-Unsubscribe": `<${unsubscribeUrl(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
      : {};

  return { to: ctx.to, subject: email.subject, text, html, headers };
}
