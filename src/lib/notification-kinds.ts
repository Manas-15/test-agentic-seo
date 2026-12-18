/**
 * The emails an account owner can switch on or off, for all of their sites. Admins always get every problem;
 * these only control the owner's own emails. Shared by the Account page, the alert digest and the database type.
 */
export const NOTIFICATION_KINDS = [
  { id: "needsHuman", label: "Tickets need a human", help: "The writer could not finish a ticket. Read its QA notes and act." },
  { id: "jobFailed", label: "A background job failed", help: "Research, audits, writing, publishing or a sync stopped with an error." },
  { id: "aiErrors", label: "AI provider problems", help: "The AI provider is out of credits, rejects the key, or limits requests." },
  { id: "budget", label: "AI budget", help: "The weekly or monthly AI budget is at 80%, or used up." },
  { id: "indexing", label: "Technical indexing problems", help: "Pages Google cannot index because of a technical problem." },
  { id: "searchConsole", label: "Search Console key", help: "The Search Console key is missing." },
  { id: "tips", label: "Getting-started tips", help: "One short email a day for your first week, with how-tos and next steps. The welcome email is always sent." },
  { id: "digest", label: "Account digest", help: "A summary of each of your sites, your top AI prompts, and what needs you on the content board. Sent on Monday, 07:00 IST (01:30 UTC).", defaultOn: true },
  { id: "digestDaily", label: "Send the digest daily instead", help: "Sends the account digest every day at 07:00 IST (01:30 UTC) instead of once a week.", defaultOn: true },
  { id: "readyAlert", label: "Content ready to publish", help: "Each morning at 08:00 UTC, when an article passed QA and is waiting for you to publish it.", defaultOn: true },
  { id: "aiAnswers", label: "Weekly AI answers report", help: "Each Monday at 08:00 UTC: how often ChatGPT and Gemini named or cited your brand, and what changed.", defaultOn: true },
  { id: "contentImpact", label: "Weekly content impact", help: "Each Monday at 08:00 UTC, once you have published content: how each article is doing in Google and in AI answers.", defaultOn: true },
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]["id"];

/** The owner's choices. A kind missing from them takes its default: on, unless the kind sets defaultOn to false. */
export function notificationPrefs(stored: Partial<Record<NotificationKind, boolean>> | null | undefined): Record<NotificationKind, boolean> {
  return Object.fromEntries(
    NOTIFICATION_KINDS.map((k) => [k.id, stored?.[k.id] ?? ("defaultOn" in k ? k.defaultOn : true)]),
  ) as Record<NotificationKind, boolean>;
}
