import "server-only";
import type { MailMessage } from "@/lib/email";
import { absoluteUrl, postalAddress } from "@/lib/lifecycle/config";
import { trackedLink } from "@/lib/lifecycle/render";
import { changeWords, percent } from "./summary";
import type { AiSiteReport, ImpactSiteReport, ReadyItem } from "./data";

// The three content emails, as plain text and HTML. Every link goes through the click endpoint, so opens and clicks are
// counted the same way as the onboarding emails: that is how we see whether these emails bring people back to the app.

export type ContentRenderContext = { to: string; token: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => v.toLocaleString("en-US");
const plural = (count: number, one: string, many = `${one}s`) => `${n(count)} ${count === 1 ? one : many}`;

const COLOR = { ink: "#111827", muted: "#4b5563", line: "#e5e7eb", brand: "#1d4ed8", good: "#047857", goodBg: "#ecfdf5", warn: "#92400e", warnBg: "#fffbeb" };

type Block = { text: string; html: string };

/** One subject line, a preheader, body blocks, and the footer, in both formats. */
function assemble(opts: { subject: string; heading: string; preheader: string; intro: string; blocks: Block[]; token: string; to: string }): MailMessage {
  const { token } = opts;
  const settings = trackedLink(token, "/account/notifications");
  const footer = [
    "You get this email because you have an AgenticSEO account.",
    `Change which emails you get: ${settings}`,
  ];
  const address = postalAddress();
  if (address) footer.push(address);

  const text = [
    opts.heading,
    "",
    opts.intro,
    "",
    ...opts.blocks.flatMap((b) => [b.text, ""]),
    "---",
    ...footer,
  ].join("\n");

  const footerHtml = `<p style="margin:0 0 6px">${esc(footer[0])}</p><p style="margin:0 0 6px">Change which emails you get: <a href="${esc(settings)}" style="color:${COLOR.muted}">Email settings</a></p>${
    address ? `<p style="margin:0 0 6px">${esc(address)}</p>` : ""
  }`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:${COLOR.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px">
<tr><td style="padding:28px 28px 8px;font-size:15px">
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 8px"><tr><td style="padding-right:8px;vertical-align:middle"><img src="${esc(absoluteUrl("/email-logo.png"))}" width="24" height="24" alt="AgenticSEO logo" style="display:block;width:24px;height:24px;border:0"></td><td style="vertical-align:middle;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.muted}">AgenticSEO</td></tr></table>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">${esc(opts.heading)}</h1>
<p style="margin:0 0 20px;line-height:1.55;color:${COLOR.muted}">${esc(opts.intro)}</p>
${opts.blocks.map((b) => b.html).join("\n")}
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLOR.line};font-size:12px;color:${COLOR.muted}">${footerHtml}</td></tr>
</table>
</td></tr></table>
<img src="${esc(absoluteUrl(`/api/mail/open/${token}`))}" width="1" height="1" alt="" style="display:block;border:0">
</body></html>`;

  return { to: opts.to, subject: opts.subject, text, html };
}

/** A call-to-action button back into the app, as HTML. The link is click-tracked. */
function button(token: string, href: string, label: string) {
  return `<p style="margin:14px 0 4px"><a href="${esc(trackedLink(token, href))}" style="display:inline-block;background:#337046;color:#ffffff;text-decoration:none;padding:11px 16px;border-radius:6px;font-weight:bold">${esc(label)}</a></p>`;
}

/** "up 8 points", "down 3 points", or "unchanged", for two rates (0 to 1). Null when there is no earlier rate. */
function pointsChange(rate: number | null, prev: number | null): string | null {
  if (rate == null || prev == null) return null;
  const p = Math.round((rate - prev) * 100);
  if (p === 0) return "unchanged";
  return `${p > 0 ? "up" : "down"} ${Math.abs(p)} ${Math.abs(p) === 1 ? "point" : "points"}`;
}

/** Morning alert: articles that passed QA and wait for publishing, by site. */
export function renderReadyEmail(items: ReadyItem[], ctx: ContentRenderContext): MailMessage {
  const { token } = ctx;
  const count = items.length;
  const subject = `${plural(count, "article")} ready to publish`;
  const sites = [...new Map(items.map((i) => [i.siteId, i])).values()];

  const blocks: Block[] = sites.map((s) => {
    const mine = items.filter((i) => i.siteId === s.siteId);
    const howTo = s.manual
      ? "Publish these on your website, then paste each live URL on its ticket so AgenticSEO can follow how they do."
      : "Your website publishes these automatically. If one is still here tomorrow, check Settings > Publishing.";
    return {
      text: [
        `${s.siteName}: ${plural(mine.length, "article")} ready`,
        ...mine.map((i) => `  - #${i.number} ${i.title} (${trackedLink(token, i.href)})`),
        `  ${howTo}`,
        `  Open the board: ${trackedLink(token, `/sites/${s.siteId}/board`)}`,
      ].join("\n"),
      html: `<div style="margin:0 0 20px;padding:14px 16px;border:1px solid ${COLOR.line};border-radius:8px">
<h2 style="font-size:16px;margin:0 0 8px">${esc(s.siteName)}: ${plural(mine.length, "article")} ready</h2>
<ul style="margin:0 0 10px;padding-left:20px;line-height:1.55">${mine
        .map((i) => `<li style="margin:0 0 4px">#${i.number} ${esc(i.title)} · <a href="${esc(trackedLink(token, i.href))}" style="color:${COLOR.brand}">Open ticket</a></li>`)
        .join("")}</ul>
<p style="margin:0 0 6px;padding:10px 12px;background:${COLOR.warnBg};border-radius:6px;color:${COLOR.warn}">${esc(howTo)}</p>
${button(token, `/sites/${s.siteId}/board`, "Open the board")}
</div>`,
    };
  });

  return assemble({
    subject,
    heading: count === 1 ? "An article is ready to publish" : "Articles are ready to publish",
    preheader: `${plural(count, "article")} passed QA and ${count === 1 ? "is" : "are"} waiting for you`,
    intro: "These passed our checks and are waiting for you to publish them. Publishing them is the next step for them to start bringing in visitors.",
    blocks,
    token,
    to: ctx.to,
  });
}

/** Weekly AI answers: how often the assistants named or cited each brand this week, against last week. */
export function renderAiAnswersEmail(reports: AiSiteReport[], ctx: ContentRenderContext): MailMessage {
  const { token } = ctx;
  const only = reports.length === 1 ? reports[0] : null;
  const subject = only
    ? `${only.name}: named or cited in ${percent(only.summary.rate)} of AI answers this week`
    : `Your weekly AI answers report: ${plural(reports.length, "site")}`;

  const blocks: Block[] = reports.map((r) => {
    const s = r.summary;
    const change = pointsChange(s.rate, s.prevRate);
    const compare = s.prevRate == null ? "No earlier week to compare yet." : `Last week: ${percent(s.prevRate)}${change ? ` (${change})` : ""}.`;
    const rivals = s.competitors.length
      ? `Named most often instead of you: ${s.competitors.map((c) => `${c.name} (${percent(c.share)})`).join(", ")}.`
      : "No rival was named in these answers this week.";
    return {
      text: [
        `${r.name}`,
        `  Named or cited in ${percent(s.rate)} of ${plural(s.runs, "run")} this week. ${compare}`,
        `  ${rivals}`,
        ...s.prompts.map((p) => `  - ${p.prompt}: ${p.showing ? "named or cited" : "not yet"} (${p.visible} of ${plural(p.runs, "run")})`),
        `  See every prompt: ${trackedLink(token, r.href)}`,
      ].join("\n"),
      html: `<div style="margin:0 0 22px;padding:16px;border:1px solid ${COLOR.line};border-radius:8px">
<h2 style="font-size:16px;margin:0 0 10px"><a href="${esc(trackedLink(token, r.href))}" style="color:${COLOR.ink};text-decoration:none">${esc(r.name)}</a></h2>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 10px"><tr>
<td style="padding-right:24px"><div style="font-size:30px;font-weight:bold;color:${COLOR.brand}">${esc(percent(s.rate))}</div><div style="font-size:12px;color:${COLOR.muted}">named or cited this week</div></td>
<td><div style="font-size:14px;color:${COLOR.ink}">${esc(compare)}</div><div style="font-size:12px;color:${COLOR.muted}">${esc(plural(s.runs, "run"))} checked across ChatGPT and Gemini</div></td>
</tr></table>
<p style="margin:0 0 10px;line-height:1.55;color:${COLOR.muted}">${esc(rivals)}</p>
${
  s.prompts.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;border-collapse:collapse">${s.prompts
        .map(
          (p) => `<tr style="border-top:1px solid ${COLOR.line}">
<td style="padding:8px 8px 8px 0;line-height:1.4">${esc(p.prompt)}</td>
<td style="padding:8px 0;white-space:nowrap;text-align:right"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${p.showing ? COLOR.goodBg : COLOR.warnBg};color:${p.showing ? COLOR.good : COLOR.warn};font-size:12px">${p.showing ? "Named or cited" : "Not yet"}</span><div style="font-size:11px;color:${COLOR.muted}">${p.visible} of ${esc(plural(p.runs, "run"))}</div></td>
</tr>`,
        )
        .join("")}</table>`
    : `<p style="margin:0;color:${COLOR.muted}">No prompt was checked this week.</p>`
}
${button(token, r.href, `See every prompt for ${r.name}`)}
</div>`,
    };
  });

  return assemble({
    subject,
    heading: "Your AI answers this week",
    preheader: only ? `Named or cited in ${percent(only.summary.rate)} of AI answers` : "How ChatGPT and Gemini talk about your brand this week",
    intro:
      "Each week we ask ChatGPT and Gemini the questions your buyers ask, and check whether the answer names or cites your brand. Mention rate is the share of answers that name or cite you, out of all answers checked.",
    blocks,
    token,
    to: ctx.to,
  });
}

/** Weekly content impact: what the published articles bring in from Google, and whether AI answers now show them. */
export function renderImpactEmail(reports: ImpactSiteReport[], ctx: ContentRenderContext): MailMessage {
  const { token } = ctx;
  const total = reports.reduce((sum, r) => sum + (r.clicks ?? 0), 0);
  const withSearch = reports.some((r) => r.searchConnected);
  const subject = withSearch
    ? `Your articles brought ${plural(total, "click")} from Google this week`
    : `How your published articles are doing`;

  const blocks: Block[] = reports.map((r) => {
    const aiLine = (i: ImpactSiteReport["items"][number]) =>
      i.aiChecked === 0 ? "Not checked yet" : `${i.aiShowing} of ${i.aiChecked} prompts`;
    const clickChange = r.searchConnected && r.clicks != null ? changeWords(r.clicks, r.prevClicks) : null;
    const googleLine = r.searchConnected
      ? `Google clicks this week: ${n(r.clicks ?? 0)}${clickChange ? ` (${clickChange})` : ""}.`
      : "Search Console is not connected, so Google clicks are not shown.";
    return {
      text: [
        `${r.name}: ${plural(r.items.length, "article")} live`,
        `  ${googleLine}`,
        ...r.items.map((i) => `  - #${i.number} ${i.title}: ${i.clicks == null ? "no Google data yet" : `${n(i.clicks)} clicks`}; AI answers ${aiLine(i)} (${trackedLink(token, i.href)})`),
        `  See the full impact: ${trackedLink(token, r.href)}`,
      ].join("\n"),
      html: `<div style="margin:0 0 22px;padding:16px;border:1px solid ${COLOR.line};border-radius:8px">
<h2 style="font-size:16px;margin:0 0 6px"><a href="${esc(trackedLink(token, r.href))}" style="color:${COLOR.ink};text-decoration:none">${esc(r.name)}</a></h2>
<p style="margin:0 0 12px;line-height:1.55;color:${COLOR.muted}">${esc(plural(r.items.length, "article"))} live. ${esc(googleLine)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;border-collapse:collapse">
<tr style="color:${COLOR.muted};font-size:12px;text-align:left"><th style="padding:6px 6px 6px 0;font-weight:normal">Article</th><th style="padding:6px;font-weight:normal;text-align:right">Google clicks</th><th style="padding:6px 0 6px 6px;font-weight:normal;text-align:right">AI answers</th></tr>
${r.items
  .map(
    (i) => `<tr style="border-top:1px solid ${COLOR.line}">
<td style="padding:8px 6px 8px 0;line-height:1.4"><a href="${esc(trackedLink(token, i.href))}" style="color:${COLOR.brand}">${esc(`#${i.number} ${i.title}`)}</a><div style="font-size:12px;color:${COLOR.muted}">Live since ${esc(i.liveAt.toISOString().slice(0, 10))}</div></td>
<td style="padding:8px 6px;text-align:right;white-space:nowrap">${i.clicks == null ? `<span style="color:${COLOR.muted}">no data yet</span>` : esc(n(i.clicks))}</td>
<td style="padding:8px 0 8px 6px;text-align:right;white-space:nowrap">${esc(aiLine(i))}</td>
</tr>`,
  )
  .join("")}
</table>
${button(token, r.href, `Open the impact page for ${r.name}`)}
</div>`,
    };
  });

  return assemble({
    subject,
    heading: "How your published content is doing",
    preheader: withSearch ? `${n(total)} clicks from Google this week` : "The articles you published, and how they show up",
    intro:
      "Here is how the articles you published are doing: the clicks they bring from Google, and whether the AI assistants now name or cite your site for the questions they answer.",
    blocks,
    token,
    to: ctx.to,
  });
}
