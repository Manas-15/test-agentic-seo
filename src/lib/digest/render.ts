import "server-only";
import type { MailMessage } from "@/lib/email";
import { absoluteUrl, postalAddress } from "@/lib/lifecycle/config";
import { trackedLink, unsubscribeUrl } from "@/lib/lifecycle/render";
import type { Change, DigestAction, DigestData, DigestSite } from "./data";
import type { DigestFrequency } from "./schedule";

// Builds the account digest email. Every link goes through the click endpoint (signed, see lifecycle/render.ts), so
// clicks are counted like the onboarding emails. Numbers are printed only when the app has them.

export type DigestRenderContext = { to: string; token: string; frequency: DigestFrequency };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => v.toLocaleString("en-US");
const NOT_ENOUGH = "not enough data yet";

/** "up 12% on the week before", "down 3%", "flat", or "not enough data yet for a week-over-week comparison". */
function trend(c: Change) {
  if (c.changePct == null) return NOT_ENOUGH + " for a week-over-week comparison";
  const p = Math.round(c.changePct * 100);
  if (p === 0) return "flat on the week before";
  return `${p > 0 ? "up" : "down"} ${Math.abs(p)}% on the week before`;
}

const dateOf = (d: Date) => d.toISOString().slice(0, 10);

/** The plain-language status lines for one site. Every line is a fact the app has, or says the app does not have it yet. */
export function siteLines(site: DigestSite): string[] {
  const lines: string[] = [];
  if (!site.searchConnected) lines.push("Search Console is not connected, so there is no search data for this site yet.");
  else if (!site.searchDay) lines.push(`Search Console: ${NOT_ENOUGH}. It has not synced this site yet.`);
  else {
    lines.push(`Clicks from Google, last 7 days to ${site.searchDay}: ${n(site.clicks!.value)} (${trend(site.clicks!)}).`);
    lines.push(`Impressions in Google, last 7 days: ${n(site.impressions!.value)} (${trend(site.impressions!)}).`);
  }
  if (!site.analytics) lines.push(`Analytics: ${NOT_ENOUGH}. Connect Google Analytics in Settings to see conversions.`);
  else {
    const pv = site.analytics.pageviews == null ? "" : `, ${n(site.analytics.pageviews)} pageviews`;
    lines.push(
      `${site.analytics.provider} (synced ${dateOf(site.analytics.syncedAt)}): ${n(site.analytics.conversions)} conversions${pv}. The app keeps no weekly history of these yet.`,
    );
  }
  lines.push(
    site.publishedThisWeek > 0
      ? `Published this week: ${n(site.publishedThisWeek)} ${site.publishedThisWeek === 1 ? "article" : "articles"}.`
      : "Published this week: none.",
  );
  const b = site.board;
  lines.push(`Content board: ${n(b.toDo)} to do, ${n(b.inProgress)} in progress, ${n(b.ready)} ready, ${n(b.needsHuman)} need you, ${n(b.published)} published.`);
  return lines;
}

function fullEmail(d: DigestData, ctx: DigestRenderContext) {
  const { token } = ctx;
  const link = (path: string) => trackedLink(token, path);
  const actions = d.actions;
  const sites = d.sites;
  const weekly = ctx.frequency === "weekly";
  const period = weekly ? "weekly" : "daily";

  const subject =
    actions.length > 0
      ? `Your AgenticSEO ${period} update: ${n(actions.length)} ${actions.length === 1 ? "item needs" : "items need"} you`
      : `Your AgenticSEO ${period} update`;
  const preheader =
    sites.length === 0
      ? "You have no sites yet. Add one to start tracking."
      : `${n(sites.length)} ${sites.length === 1 ? "site" : "sites"} · ${n(actions.length)} ${actions.length === 1 ? "item" : "items"} need you`;
  const heading = weekly ? "This week on AgenticSEO" : "Your daily update from AgenticSEO";
  const footer = [
    "You get this email because you have an AgenticSEO account.",
    `Stop these emails: ${unsubscribeUrl(token)}`,
    `Email settings: ${link("/account/notifications")}`,
  ];
  const address = postalAddress();
  if (address) footer.push(address);

  const siteText = sites.flatMap((s) => [
    `${s.name} (${link(s.href)})`,
    ...siteLines(s).map((l) => `  ${l}`),
    s.nextUp.length ? "  Next up:" : "",
    ...s.nextUp.map((t) => `    - #${t.number} ${t.title} (${link(t.href)})`),
    "",
  ]);
  const promptText = d.prompts.map((p) => `- ${p.prompt} (${p.siteName}): ${n(p.demand)}, ${p.demandSource}`);
  const actionText = actions.map((a) => `[ ] ${a.title} (${a.siteName}): ${a.reason} ${link(a.href)}`);

  const text = [
    heading,
    "",
    ...(sites.length === 0
      ? ["You have no sites yet. Add a site to start tracking AI answers and search traffic.", "", `Add a site: ${link("/sites")}`]
      : [
          "Your sites",
          "",
          ...siteText,
          "Top prompts by demand",
          ...(promptText.length ? promptText : [`No tracked prompts with a demand estimate yet.`]),
          "",
          "Needs your action",
          ...(actionText.length ? actionText : ["Nothing needs you right now."]),
        ]),
    "",
    "---",
    ...footer,
  ].join("\n");

  const linkHtml = (href: string, label: string) =>
    `<a href="${esc(link(href))}" style="color:#1d4ed8">${esc(label)}</a>`;

  const table = (rows: string) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-bottom:1px solid #e5e7eb;font-size:14px">${rows}</table>`;
  const cta = (href: string, label: string) =>
    `<p style="margin:24px 0 8px"><a href="${esc(link(href))}" style="display:inline-block;background:#337046;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:6px;font-weight:bold">${esc(label)}</a></p>`;

  // Site metrics as value rows: the number, then a green up or red down arrow with the change on the week before.
  // The period ("last 7 days to ...") is printed once, under the site name, not in each row.
  const row = (label: string, value: string, extra = "") =>
    `<tr><td style="padding:10px 0;border-top:1px solid #e5e7eb;color:#6b7280;width:45%;padding-right:12px;vertical-align:top">${esc(label)}</td><td style="padding:10px 0;border-top:1px solid #e5e7eb;font-weight:600;vertical-align:top">${value}${extra}</td></tr>`;
  const fullRow = (text: string) =>
    `<tr><td colspan="2" style="padding:10px 0;border-top:1px solid #e5e7eb;vertical-align:top">${esc(text)}</td></tr>`;
  const trendHtml = (c: Change) => {
    if (c.changePct == null) return `<br><span style="color:#6b7280;font-size:12px;font-weight:normal">no week before to compare yet</span>`;
    const p = Math.round(c.changePct * 100);
    if (p === 0) return ` <span style="color:#6b7280;font-weight:normal">— flat</span>`;
    const up = p > 0;
    return ` <span style="color:${up ? "#15803d" : "#b91c1c"};font-weight:bold">${up ? "▲" : "▼"} ${Math.abs(p)}%</span>`;
  };
  // The content board as status chips: one per status with a count, zero counts left out.
  const boardChips = (b: DigestSite["board"]) => {
    const chips: [number, string, string][] = [
      [b.needsHuman, "need you", "#b91c1c"],
      [b.ready, "ready", "#15803d"],
      [b.inProgress, "in progress", "#2563eb"],
      [b.toDo, "to do", "#6b7280"],
      [b.published, "published", "#337046"],
    ];
    const shown = chips.filter(([count]) => count > 0);
    if (!shown.length) return `<span style="color:#6b7280;font-weight:normal">Nothing on the board yet</span>`;
    return shown
      .map(
        ([count, label, color]) =>
          `<span style="display:inline-block;margin:0 6px 6px 0;padding:3px 10px;border:1px solid #e5e7eb;border-radius:999px;font-size:12px;font-weight:600;color:#111827;white-space:nowrap"><span style="color:${color}">&#9679;</span> ${n(count)} ${label}</span>`,
      )
      .join("");
  };
  const siteBody = (s: DigestSite) => {
    const rows: string[] = [];
    if (!s.searchConnected) rows.push(fullRow("Search Console is not connected, so there is no search data for this site yet."));
    else if (!s.searchDay) rows.push(fullRow("Search Console: not enough data yet. It has not synced this site yet."));
    else {
      rows.push(row("Clicks from Google", n(s.clicks!.value), trendHtml(s.clicks!)));
      rows.push(row("Impressions in Google", n(s.impressions!.value), trendHtml(s.impressions!)));
    }
    if (!s.analytics) rows.push(fullRow("Analytics: not enough data yet. Connect Google Analytics in Settings to see conversions."));
    else {
      const pv = s.analytics.pageviews == null ? "" : `, ${n(s.analytics.pageviews)} pageviews`;
      rows.push(row(`${s.analytics.provider} (synced ${dateOf(s.analytics.syncedAt)})`, `${n(s.analytics.conversions)} conversions${pv}`));
    }
    rows.push(row("Published this week", s.publishedThisWeek > 0 ? `${n(s.publishedThisWeek)} ${s.publishedThisWeek === 1 ? "article" : "articles"}` : "none"));
    const b = s.board;
    rows.push(row("Content board", boardChips(b)));
    return rows.join("");
  };
  // A brand-colored square with the site's first letter. No external image, so nothing leaves the app to draw it.
  const badge = (name: string) =>
    `<span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:6px;background:#337046;color:#ffffff;font-weight:bold;font-size:15px">${esc((name.trim()[0] ?? "?").toUpperCase())}</span>`;

  const siteHtml = sites
    .map(
      (s) => `<div style="margin:0 0 28px">
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 10px"><tr>
<td style="padding-right:10px;vertical-align:middle">${badge(s.name)}</td>
<td style="vertical-align:middle"><h2 style="font-size:18px;margin:0;font-weight:bold">${linkHtml(s.href, s.name)}</h2>${
        s.searchDay ? `<div style="font-size:12px;color:#6b7280;margin-top:2px">Last 7 days to ${esc(s.searchDay)}</div>` : ""
      }</td></tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-bottom:1px solid #e5e7eb;font-size:14px">${siteBody(s)}</table>
${
  s.nextUp.length
    ? `<p style="margin:14px 0 6px;font-weight:bold;font-size:14px">Next up</p>${table(
        s.nextUp
          .map(
            (t) =>
              `<tr><td style="padding:8px 0;border-top:1px solid #e5e7eb;font-size:14px">#${t.number} ${esc(t.title)}</td><td style="padding:8px 0;border-top:1px solid #e5e7eb;text-align:right;font-size:14px">${linkHtml(t.href, "Open")}</td></tr>`,
          )
          .join(""),
      )}`
    : ""
}
</div>`,
    )
    .join("");

  const promptHtml = d.prompts.length
    ? table(
        d.prompts
          .map(
            (p) =>
              `<tr><td style="padding:10px 0;border-top:1px solid #e5e7eb;font-size:14px">${esc(p.prompt)}<br><span style="color:#6b7280;font-size:12px">${esc(p.siteName)} · ${esc(p.demandSource)}</span></td><td style="padding:10px 0;border-top:1px solid #e5e7eb;text-align:right;font-weight:600;font-size:14px;vertical-align:top">${n(p.demand)}</td></tr>`,
          )
          .join(""),
      )
    : `<p style="margin:0 0 20px;color:#6b7280">No tracked prompts with a demand estimate yet.</p>`;

  const actionHtml = actions.length
    ? table(
        actions
          .map(
            (a: DigestAction) =>
              `<tr><td style="padding:10px 0;border-top:1px solid #e5e7eb;font-size:14px"><strong>${esc(a.title)}</strong> <span style="color:#6b7280">(${esc(a.siteName)})</span><br><span style="color:#374151">${esc(a.reason)}</span></td><td style="padding:10px 0;border-top:1px solid #e5e7eb;text-align:right;vertical-align:top;font-size:14px">${linkHtml(a.href, "Open")}</td></tr>`,
          )
          .join(""),
      )
    : `<p style="margin:0 0 20px;color:#6b7280">Nothing needs you right now.</p>`;

  const body = sites.length
    ? `${siteHtml}
<h2 style="font-size:16px;margin:8px 0 10px">Top prompts by demand</h2>
${promptHtml}
<h2 style="font-size:16px;margin:24px 0 10px">Needs your action</h2>
${actionHtml}
${cta("/", "Open AgenticSEO")}`
    : `<p style="margin:0 0 20px">You have no sites yet. Add a site to start tracking AI answers and search traffic.</p>
${cta("/sites", "Add a site")}`;

  const footerHtml = footer
    .map((line) => {
      const href = line.match(/https?:\/\/\S+/)?.[0];
      if (!href) return `<p style="margin:0 0 6px">${esc(line)}</p>`;
      const [before, after] = line.split(href);
      return `<p style="margin:0 0 6px">${esc(before)}<a href="${esc(href)}" style="color:#4b5563">${esc(href)}</a>${esc(after ?? "")}</p>`;
    })
    .join("");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111827">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px">
<tr><td style="padding:24px 28px 0"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="padding-right:8px;vertical-align:middle"><img src="${esc(absoluteUrl("/email-logo.png"))}" width="24" height="24" alt="AgenticSEO logo" style="display:block;width:24px;height:24px;border:0"></td><td style="vertical-align:middle;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#4b5563">AgenticSEO</td></tr></table></td></tr>
<tr><td style="padding:16px 28px 8px;font-size:15px">
<h1 style="font-size:24px;line-height:1.25;margin:0 0 20px;letter-spacing:-0.02em">${esc(heading)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#4b5563">${footerHtml}</td></tr>
</table>
</td></tr></table>
<img src="${esc(absoluteUrl(`/api/mail/open/${token}`))}" width="1" height="1" alt="" style="display:block;border:0">
</body></html>`;

  return { subject, text, html };
}

/** The message to hand to a transport. Digests carry one-click unsubscribe headers, as the tips do. */
export function renderDigest(data: DigestData, ctx: DigestRenderContext): MailMessage {
  const { subject, text, html } = fullEmail(data, ctx);
  return {
    to: ctx.to,
    subject,
    text,
    html,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl(ctx.token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
