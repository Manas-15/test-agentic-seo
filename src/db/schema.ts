import {
  pgTable,
  text,
  integer,
  timestamp,
  jsonb,
  boolean,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  /** AI model settings shared by all of the account's sites. Null = not set (each site uses its own). */
  aiConfig: jsonb("ai_config").$type<{ provider: string; model: string; baseUrl: string; taskModels: Record<string, string>; chatgptModel?: string; geminiModel?: string } | null>(),
  /** Encrypted AI keys (same format as sites.secrets). */
  aiSecrets: text("ai_secrets").notNull().default(""),
  /** Set by an admin. A disabled account cannot log in, and its scheduled jobs do not run. */
  disabled: boolean("disabled").notNull().default(false),
  /** Plan: free, starter or pro (paid, monthly credits) or internal (no charge, no limits). */
  plan: text("plan").$type<"free" | "starter" | "pro" | "internal">().notNull().default("free"),
  /** Credits left. Every AI action spends some. New accounts start with the Free plan's 50. Paid plans reset it each month. */
  credits: integer("credits").notNull().default(50),
  /** When the credits stop working. New accounts get 7 days for the free credits. Null for paid and internal accounts. */
  creditsExpireAt: timestamp("credits_expire_at", { withTimezone: true }).default(sql`now() + interval '7 days'`),
  /** Stripe customer for this account, set at the first checkout. Null for free and admin-set accounts. */
  stripeCustomerId: text("stripe_customer_id"),
  /** Stripe subscription for the Starter or Pro plan. */
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** Stripe subscription status: active, trialing, past_due, canceled, unpaid and so on. Null when there is no subscription. */
  subscriptionStatus: text("subscription_status"),
  /** Which emails this account gets about all of its sites. A kind missing here is on. */
  notifications: jsonb("notifications")
    .$type<Partial<Record<import("@/lib/notification-kinds").NotificationKind, boolean>>>()
    .notNull()
    .default({}),
  /** Admin override of the site limit. Null = the plan's limit. -1 = unlimited. */
  siteLimitOverride: integer("site_limit_override"),
  /** Admin override of web-search AI checks. Null = the plan's setting. */
  webSearchOverride: boolean("web_search_override"),
  /** Where and on what the person signed up. Read from the sign-up request, empty when the host sends no place. */
  signupMethod: text("signup_method").$type<"password" | "email_code" | "google">(),
  signupDevice: text("signup_device").notNull().default(""),
  signupBrowser: text("signup_browser").notNull().default(""),
  signupOs: text("signup_os").notNull().default(""),
  signupCountry: text("signup_country").notNull().default(""),
  signupRegion: text("signup_region").notNull().default(""),
  signupCity: text("signup_city").notNull().default(""),
  createdAt: createdAt(),
});

/** Every change to an account's credits: grants, monthly resets, spends and refunds. The balance lives on users.credits. */
export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    siteId: text("site_id"),
    /** Positive adds credits, negative spends them. */
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    /** signup, monthly, spend, refund, topup or admin. */
    kind: text("kind").notNull(),
    note: text("note").notNull().default(""),
    /** Stripe invoice id for a monthly grant. A repeated webhook with the same reference changes nothing. */
    reference: text("reference"),
    createdAt: createdAt(),
  },
  (t) => [index("credit_tx_user_idx").on(t.userId, t.createdAt), uniqueIndex("credit_tx_reference_idx").on(t.userId, t.reference)],
);
export type CreditTransaction = typeof creditTransactions.$inferSelect;

/** The platform's AI model and keys, set by an admin. One row, id "default". Every site uses it. */
export const platformAi = pgTable("platform_ai", {
  id: text("id").primaryKey(),
  aiConfig: jsonb("ai_config").$type<{ provider: string; model: string; baseUrl: string; taskModels: Record<string, string>; chatgptModel?: string; geminiModel?: string } | null>(),
  /** Encrypted AI keys (same format as sites.secrets). */
  aiSecrets: text("ai_secrets").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One-time sign-in code, sent by email. Only a hash is stored. */
export const loginCodes = pgTable("login_codes", {
  id: id(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const SUPPORT_KINDS = ["support", "feedback", "feature_request"] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

export const WAITLIST_STATUSES = ["waiting", "invited", "joined", "rejected"] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

/** People who asked for access. An admin approves them one at a time; only approved emails can create an account. */
export const waitlistEntries = pgTable("waitlist_entries", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  company: text("company").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").$type<WaitlistStatus>().notNull().default("waiting"),
  invitedAt: timestamp("invited_at", { withTimezone: true }),
  /** SHA-256 of the link token in the approval email (/waitlist?invite=...). Cleared once the account is created. */
  inviteTokenHash: text("invite_token_hash"),
  createdAt: createdAt(),
});

export const SUPPORT_STATUSES = ["open", "pending", "closed"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const supportTickets = pgTable("support_tickets", {
  id: id(),
  /** Short reference shown to the customer, for example S7KQ2M. */
  ref: text("ref").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  /** What the message is: a support question, feedback, or a feature request. */
  kind: text("kind").$type<SupportKind>().notNull().default("support"),
  status: text("status").$type<SupportStatus>().notNull().default("open"),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supportMessages = pgTable("support_messages", {
  id: id(),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => supportTickets.id, { onDelete: "cascade" }),
  author: text("author").$type<"customer" | "staff">().notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: id(),
  email: text("email").notNull().unique(),
  /** Set when the reader clicks the link in the confirmation email. Only confirmed addresses get issues. */
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  /** sha256 of the confirmation token in the email. Null once confirmed. */
  confirmTokenHash: text("confirm_token_hash"),
  confirmExpiresAt: timestamp("confirm_expires_at", { withTimezone: true }),
  /** Set when the reader unsubscribes. Such an address must confirm again before it gets issues. */
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** One row per blog post sent to the newsletter. The slug is unique, so a post cannot be sent twice by mistake. */
export const newsletterIssues = pgTable("newsletter_issues", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  recipients: integer("recipients").notNull().default(0),
  failed: integer("failed").notNull().default(0),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** Personal API tokens for headless clients (MCP over HTTP). Only the SHA-256 of the token is stored. */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** First characters of the token, shown in the list so people can tell tokens apart. */
    prefix: text("prefix").notNull(),
    tokenHash: text("token_hash").notNull(),
    /** read: query tools only. write: may also create and change tickets. */
    scope: text("scope").$type<"read" | "write">().notNull().default("read"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("api_tokens_hash_idx").on(t.tokenHash), index("api_tokens_user_idx").on(t.userId)],
);

/** An OAuth client that registered itself (dynamic client registration), such as Claude Code or Cursor. */
export const oauthClients = pgTable("oauth_clients", {
  id: text("id").primaryKey(), // public client id, random
  name: text("name").notNull(),
  redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  createdAt: createdAt(),
});

/** One-time authorization codes. Only the SHA-256 of the code is stored; a code works once and for 60 seconds. */
export const oauthCodes = pgTable(
  "oauth_codes",
  {
    id: text("id").primaryKey(), // sha256 of the code
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge").notNull(),
    scope: text("scope").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("oauth_codes_expires_idx").on(t.expiresAt)],
);

/** OAuth access and refresh tokens. Only the SHA-256 of each token is stored. */
export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: text("id").primaryKey(), // sha256 of the token
    kind: text("kind").$type<"access" | "refresh">().notNull(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("oauth_tokens_client_user_idx").on(t.clientId, t.userId)],
);

export const passwordResets = pgTable("password_resets", {
  id: text("id").primaryKey(), // sha256 of the emailed token
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** A tenant site (workspace). Everything else hangs off a site. */
export const sites = pgTable("sites", {
  id: id(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  siteUrl: text("site_url").notNull(),
  cmsType: text("cms_type").notNull().default("manual"),
  /** Non-secret settings: business profile, integration ids, schedule, QA rules. */
  config: jsonb("config").$type<import("@/lib/site-config").SiteConfig>().notNull(),
  /** AI spend caps for this site, set by the admin (not by the site's owner). AI jobs stop when either is used up. */
  aiMonthlyBudgetUsd: real("ai_monthly_budget_usd").notNull().default(5),
  aiWeeklyBudgetUsd: real("ai_weekly_budget_usd").notNull().default(1),
  /** AES-256-GCM encrypted JSON of all API keys and passwords. */
  secrets: text("secrets").notNull().default(""),
  lastResearchAt: timestamp("last_research_at", { withTimezone: true }),
  lastAuditAt: timestamp("last_audit_at", { withTimezone: true }),
  lastConversionsAt: timestamp("last_conversions_at", { withTimezone: true }),
  lastPromptsAt: timestamp("last_prompts_at", { withTimezone: true }),
  lastGscDailyAt: timestamp("last_gsc_daily_at", { withTimezone: true }),
  /** Latest agent readiness report (AFDocs-style, whole site). Null = not checked yet. */
  agentReadiness: jsonb("agent_readiness").$type<import("@/lib/seo/agent-readiness").ReadinessReport>(),
  createdAt: createdAt(),
});

/** Teammates on a site. The owner is sites.ownerId, not a row here. Admins manage members and can delete the site. */
export const SITE_ROLES = ["admin", "member"] as const;
export type SiteRole = (typeof SITE_ROLES)[number];

/**
 * A person invited to a site. Pending until they accept (joinedAt is null). Only a hash of the invite link token is stored,
 * and it is cleared once the invite is accepted.
 */
export const siteMembers = pgTable(
  "site_members",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<SiteRole>().notNull().default("member"),
    /** Set once the invited person accepts. Null while the invite is pending. */
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedById: text("invited_by_id").references(() => users.id, { onDelete: "set null" }),
    inviteTokenHash: text("invite_token_hash"),
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("site_members_site_email_idx").on(t.siteId, t.email), index("site_members_user_idx").on(t.userId)],
);

export const TICKET_STATUSES = [
  "backlog",
  "todo",
  "writing",
  "qa",
  "rewrite",
  "ready",
  "publishing",
  "published",
  "needs_human",
  "cancelled",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_TYPES = [
  "new_content",
  "refresh",
  "landing_page",
  "comparison",
  "internal_links",
  "snippet",
  "technical",
] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

export const tickets = pgTable(
  "tickets",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    /** Day this ticket is planned to publish, YYYY-MM-DD. Null = not on the calendar. */
    scheduledFor: text("scheduled_for"),
    type: text("type").$type<TicketType>().notNull(),
    source: text("source").$type<"research" | "audit" | "manual" | "prompts">().notNull(),
    status: text("status").$type<TicketStatus>().notNull().default("todo"),
    priority: integer("priority").notNull().default(2), // 1 high, 2 medium, 3 low
    score: real("score"),
    title: text("title").notNull(),
    keyword: text("keyword").notNull(),
    secondaryKeywords: jsonb("secondary_keywords").$type<string[]>().notNull().default([]),
    intent: text("intent").notNull().default(""),
    targetUrl: text("target_url"),
    proposedSlug: text("proposed_slug"),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default({}),
    brief: text("brief").notNull().default(""),
    attempts: integer("attempts").notNull().default(0),
    currentArticleId: text("current_article_id"),
    publishedUrl: text("published_url"),
    /** The GitHub pull request opened for this ticket (page changes). `merged` moves the ticket to Published. */
    githubPr: jsonb("github_pr").$type<{ repo: string; number: number; url: string; branch: string; state: "open" | "merged" | "closed"; checkedAt: string }>(),
    lastError: text("last_error"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("tickets_site_number").on(t.siteId, t.number), index("tickets_site_status").on(t.siteId, t.status)],
);

export type ArticleImage = { assetId: string; sourceUrl: string; alt: string; caption?: string };
export type FaqItem = { question: string; answer: string };

export const articles = pgTable("articles", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  metaTitle: text("meta_title").notNull().default(""),
  metaDescription: text("meta_description").notNull().default(""),
  excerpt: text("excerpt").notNull().default(""),
  bodyMarkdown: text("body_markdown").notNull(),
  faq: jsonb("faq").$type<FaqItem[]>().notNull().default([]),
  schemaJsonLd: jsonb("schema_json_ld").$type<Record<string, unknown> | null>(),
  images: jsonb("images").$type<ArticleImage[]>().notNull().default([]),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

export type QaCheck = { id: string; label: string; passed: boolean; critical: boolean; detail: string };

export const qaReports = pgTable("qa_reports", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "cascade" }),
  articleId: text("article_id")
    .notNull()
    .references(() => articles.id, { onDelete: "cascade" }),
  passed: boolean("passed").notNull(),
  score: integer("score").notNull(),
  readingGrade: real("reading_grade"),
  checks: jsonb("checks").$type<QaCheck[]>().notNull().default([]),
  areaScores: jsonb("area_scores").$type<Record<string, number>>().notNull().default({}),
  criticalFails: jsonb("critical_fails").$type<string[]>().notNull().default([]),
  requiredFixes: jsonb("required_fixes").$type<string[]>().notNull().default([]),
  summary: text("summary").notNull().default(""),
  createdAt: createdAt(),
});

/** Read-only share links for reviewing a ticket's draft (like a Figma comment link). */
export const reviewLinks = pgTable("review_links", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export type ReviewNoteStatus = "open" | "resolved" | "applied";

/** Notes on a draft from the team or from reviewers with a share link. Notes never change the draft. */
export const reviewNotes = pgTable(
  "review_notes",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    /** The draft version the note was written on. */
    articleId: text("article_id").references(() => articles.id, { onDelete: "set null" }),
    articleVersion: integer("article_version"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    /** The text the reviewer selected, if any. */
    quote: text("quote").notNull().default(""),
    body: text("body").notNull(),
    status: text("status").$type<ReviewNoteStatus>().notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [index("review_notes_ticket").on(t.ticketId)],
);

export type UsageKind = "ai" | "serp" | "keywords" | "screenshot" | "analytics" | "search_console" | "ai_search";

/** One AI call (tokens) or one batch of external calls (units), for usage reporting. */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    jobId: text("job_id"),
    ticketId: text("ticket_id"),
    kind: text("kind").$type<UsageKind>().notNull(),
    /** For AI: the job type (research, brief, writer, qa, ...). For others: what it was for. */
    task: text("task").notNull().default(""),
    provider: text("provider").notNull().default(""),
    model: text("model").notNull().default(""),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    /** Number of requests, searches or screenshots (for non-AI kinds; 1 for AI calls). */
    units: integer("units").notNull().default(1),
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("usage_site_created").on(t.siteId, t.createdAt), index("usage_job").on(t.jobId), index("usage_ticket").on(t.ticketId)],
);

export type PromptAction = "covered" | "update" | "new";

/** Prompts people type into AI assistants (ChatGPT, Gemini) to find products like the site's. */
export const aiPrompts = pgTable(
  "ai_prompts",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    topic: text("topic").notNull().default(""),
    /** The search keyword that carries the same need (for demand estimates and tickets). */
    keyword: text("keyword").notNull().default(""),
    stage: text("stage").notNull().default(""),
    source: text("source").$type<"ai" | "manual">().notNull().default("ai"),
    /** Estimated monthly demand of the keyword, and where the number comes from. */
    demand: integer("demand"),
    demandSource: text("demand_source").notNull().default(""),
    /** Best page or ticket that answers the prompt. */
    mappedUrl: text("mapped_url"),
    mappedTicketId: text("mapped_ticket_id"),
    matchScore: integer("match_score"),
    action: text("action").$type<PromptAction>(),
    matchReason: text("match_reason").notNull().default(""),
    /** Ticket made for a gap (new content or an update). */
    gapTicketId: text("gap_ticket_id"),
    active: boolean("active").notNull().default(true),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_prompts_site").on(t.siteId)],
);

/** One run of one prompt in one AI assistant: did it name or cite the site, and which competitors. */
export const aiPromptChecks = pgTable(
  "ai_prompt_checks",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    promptId: text("prompt_id")
      .notNull()
      .references(() => aiPrompts.id, { onDelete: "cascade" }),
    engine: text("engine").$type<"chatgpt" | "gemini">().notNull(),
    model: text("model").notNull().default(""),
    mentioned: boolean("mentioned").notNull().default(false),
    cited: boolean("cited").notNull().default(false),
    citedUrls: jsonb("cited_urls").$type<string[]>().notNull().default([]),
    citedDomains: jsonb("cited_domains").$type<string[]>().notNull().default([]),
    competitors: jsonb("competitors").$type<string[]>().notNull().default([]),
    answerExcerpt: text("answer_excerpt").notNull().default(""),
    error: text("error"),
    jobId: text("job_id"),
    /** Repeated runs of one prompt in one engine share a round. Answers change per run, so the mention rate of a round is the metric. Null = old single run. */
    round: text("round"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_prompt_checks_prompt").on(t.promptId, t.createdAt)],
);



/** Binary assets (screenshots). Stored base64 so it works on any Postgres driver. */
export const assets = pgTable("assets", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  dataBase64: text("data_base64").notNull(),
  sourceUrl: text("source_url").notNull().default(""),
  alt: text("alt").notNull().default(""),
  /** True for product screenshots the team uploaded for writers to use. */
  library: boolean("library").notNull().default(false),
  /** What the image shows, so the writer can pick the right one. */
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
});

export const JOB_TYPES = ["research", "audit", "conversions", "inventory", "pipeline", "prompts", "gsc_daily", "indexing", "site_audit", "content_review", "competitors"] as const;
export type JobType = (typeof JOB_TYPES)[number];

/**
 * Problems the admin should act on: failed jobs, AI billing or key errors, budget caps, sites with issues.
 * A new alert is emailed to the admins. An open alert with the same key is updated, not repeated.
 */
export const adminAlerts = pgTable(
  "admin_alerts",
  {
    id: id(),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    severity: text("severity").$type<"critical" | "warning">().notNull(),
    siteId: text("site_id"),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("admin_alerts_key").on(t.key)],
);

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    type: text("type").$type<JobType>().notNull(),
    status: text("status").$type<"queued" | "running" | "done" | "failed" | "cancelled">().notNull().default("queued"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    log: text("log").notNull().default(""),
    error: text("error"),
    trigger: text("trigger").$type<"schedule" | "manual">().notNull().default("manual"),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("jobs_status_run_at").on(t.status, t.runAt)],
);

export type ContentReview = {
  areaScores: Record<string, number>;
  summary: string;
  strengths: string[];
  fixes: { priority: 1 | 2 | 3; fix: string; why: string }[];
  mainKeyword: string;
  action: "keep" | "refresh" | "rewrite";
  model: string;
};

/** Every try to send an article to the site's CMS: what was sent, where it ended up, and any error. Kept as the publishing history. */
export const publications = pgTable(
  "publications",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    articleId: text("article_id").notNull(),
    articleVersion: integer("article_version").notNull().default(1),
    /** The publisher: "wordpress". */
    target: text("target").notNull(),
    /** draft = saved unpublished in the CMS. publish = made live. */
    mode: text("mode").$type<"draft" | "publish">().notNull(),
    /** created = a new post. updated = an existing live post was changed. */
    action: text("action").$type<"created" | "updated">(),
    status: text("status").$type<"pending" | "success" | "failed">().notNull().default("pending"),
    remoteId: text("remote_id"),
    /** Public address of the post (or its preview for a draft). */
    remoteUrl: text("remote_url"),
    /** Address of the post in the CMS editor. */
    editUrl: text("edit_url"),
    error: text("error"),
    notes: jsonb("notes").$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("publications_site_created").on(t.siteId, t.createdAt), index("publications_ticket").on(t.ticketId)],
);

/** Keywords competitors rank for and the site does not (or ranks lower for). Rebuilt by the "competitors" job. */
export const competitorKeywords = pgTable(
  "competitor_keywords",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    keyword: text("keyword").notNull(),
    volume: integer("volume"),
    difficulty: integer("difficulty"),
    cpc: real("cpc"),
    intent: text("intent"),
    kind: text("kind").$type<"missing" | "weak" | "behind">().notNull(),
    ourPosition: integer("our_position"),
    ourUrl: text("our_url").notNull().default(""),
    competitors: jsonb("competitors").$type<{ domain: string; position: number; url: string }[]>().notNull().default([]),
    opportunity: integer("opportunity").notNull().default(0),
    /** Set when the person made a ticket from this gap. Kept when the analysis runs again. */
    ticketId: text("ticket_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("competitor_keywords_site_kw").on(t.siteId, t.keyword), index("competitor_keywords_site_opp").on(t.siteId, t.opportunity)],
);

/** Site inventory: one row per known URL, enriched with GSC and analytics data. */
export const pages = pgTable(
  "pages",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    path: text("path").notNull(),
    title: text("title").notNull().default(""),
    pageType: text("page_type").notNull().default("other"),
    lastmod: text("lastmod"),
    clicks: integer("clicks").notNull().default(0),
    impressions: integer("impressions").notNull().default(0),
    ctr: real("ctr").notNull().default(0),
    position: real("position"),
    pageviews: integer("pageviews").notNull().default(0),
    conversions: integer("conversions").notNull().default(0),
    /** On-page SEO audit (the "site_audit" job). Null score = not audited yet. */
    metaDescription: text("meta_description").notNull().default(""),
    h1: text("h1").notNull().default(""),
    wordCount: integer("word_count"),
    httpStatus: integer("http_status"),
    seoScore: integer("seo_score"),
    seoIssues: jsonb("seo_issues").$type<{ code: string; severity: "high" | "medium" | "low"; message: string; fix: string }[]>().notNull().default([]),
    auditedAt: timestamp("audited_at", { withTimezone: true }),
    /** AI review of the article itself (the "content_review" job). Null score = not reviewed yet. */
    contentScore: integer("content_score"),
    contentReview: jsonb("content_review").$type<ContentReview | null>(),
    contentReviewedAt: timestamp("content_reviewed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pages_site_path").on(t.siteId, t.path)],
);

/** Daily Search Console numbers. page = "" is the site total (from the date-only query); other rows are one page on one day. */
/** Latest Search Console indexing result for one page of a site, with the diagnosis: technical (developers) or content (writers). */
export const indexingChecks = pgTable(
  "indexing_checks",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    verdict: text("verdict").notNull().default(""),
    coverageState: text("coverage_state").notNull().default(""),
    indexingState: text("indexing_state").notNull().default(""),
    robotsState: text("robots_state").notNull().default(""),
    pageFetchState: text("page_fetch_state").notNull().default(""),
    lastCrawlTime: text("last_crawl_time"),
    category: text("category").$type<"technical" | "content" | "discovery" | "ok" | "unknown">().notNull().default("unknown"),
    reason: text("reason").notNull().default(""),
    fix: text("fix").notNull().default(""),
    ticketId: text("ticket_id"),
    handedOffAt: timestamp("handed_off_at", { withTimezone: true }),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("indexing_checks_site_url").on(t.siteId, t.url)],
);

export const gscDaily = pgTable(
  "gsc_daily",
  {
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    page: text("page").notNull().default(""),
    clicks: integer("clicks").notNull().default(0),
    impressions: integer("impressions").notNull().default(0),
    ctr: real("ctr").notNull().default(0),
    position: real("position"),
  },
  (t) => [uniqueIndex("gsc_daily_site_date_page").on(t.siteId, t.date, t.page), index("gsc_daily_site_page").on(t.siteId, t.page)],
);

/** Step 8: what the team teaches the agents about the business and the writing. */
export const learnings = pgTable("learnings", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  ticketId: text("ticket_id"),
  scope: text("scope").$type<"business" | "writing" | "research" | "qa">().notNull(),
  content: text("content").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/** Saved weekly reports from research, audit and conversion runs. */
export const reports = pgTable("reports", {
  id: id(),
  siteId: text("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"research" | "audit" | "conversions" | "prompts">().notNull(),
  summary: text("summary").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export type Site = typeof sites.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Publication = typeof publications.$inferSelect;
export type QaReport = typeof qaReports.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Learning = typeof learnings.$inferSelect;
export type ReviewNote = typeof reviewNotes.$inferSelect;
export type ReviewLink = typeof reviewLinks.$inferSelect;
export type UsageEvent = typeof usageEvents.$inferSelect;
export type AiPrompt = typeof aiPrompts.$inferSelect;
export type AiPromptCheck = typeof aiPromptChecks.$inferSelect;

export const LIFECYCLE_STATUSES = ["pending", "sending", "sent", "failed", "skipped", "suppressed"] as const;
export type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];

/**
 * One onboarding email to one account: the welcome email (day 0) and the tips for days 1 to 7.
 * Created as "pending" at sign-up with its due time. The scheduler sends it when due, then records it here,
 * so the unique (user, step) index means a step can never be created, or sent, twice.
 */
export const emailSends = pgTable(
  "email_sends",
  {
    id: id(),
    /** Random, unguessable. It is the only id in tracking and unsubscribe links. */
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "welcome", "tip-1" ... "tip-7" (src/lib/lifecycle/sequence.ts), "digest-<period>" (src/lib/digest/schedule.ts),
     *  or "ready-<day>", "ai-answers-<week>", "impact-<week>" (src/lib/content-email/schedule.ts). */
    step: text("step").notNull(),
    /** Welcome is transactional and always goes. Tips follow the "tips" preference, the digest the "digest" one. The content emails each follow their own. */
    kind: text("kind").$type<"transactional" | "tips" | "digest" | "ready" | "ai-answers" | "impact">().notNull(),
    status: text("status").$type<LifecycleStatus>().notNull().default("pending"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    /** Address and subject at the time of sending. */
    toEmail: text("to_email").notNull().default(""),
    subject: text("subject").notNull().default(""),
    /** The transport that took the message: "log" in development, or the provider name (resend, brevo, sendgrid). */
    transport: text("transport"),
    messageId: text("message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("email_sends_user_step").on(t.userId, t.step), index("email_sends_status_due").on(t.status, t.dueAt)],
);

/** Opens (tracking pixel) and clicks (wrapped links) for a send. Each hit is one row. */
export const emailEvents = pgTable(
  "email_events",
  {
    id: id(),
    sendId: text("send_id")
      .notNull()
      .references(() => emailSends.id, { onDelete: "cascade" }),
    type: text("type").$type<"open" | "click">().notNull(),
    /** For clicks: the address the link pointed to. */
    url: text("url"),
    createdAt: createdAt(),
  },
  (t) => [index("email_events_send").on(t.sendId)],
);

export type EmailSend = typeof emailSends.$inferSelect;

/** Blog posts written or uploaded in the admin panel. Published ones show on the public blog next to the markdown files in content/blog. */
export const blogPosts = pgTable(
  "blog_posts",
  {
    id: id(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    pillar: text("pillar").notNull().default("tools"),
    type: text("type").notNull().default("guide"),
    keyword: text("keyword").notNull().default(""),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    faq: jsonb("faq").$type<{ q: string; a: string }[]>().notNull().default([]),
    author: text("author").notNull().default("AgenticSEO Editorial Team"),
    bodyMarkdown: text("body_markdown").notNull().default(""),
    status: text("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("blog_posts_slug").on(t.slug), index("blog_posts_status").on(t.status)],
);

export type BlogPostRow = typeof blogPosts.$inferSelect;

/** Directory and press badges shown in the "Featured on" strip above the marketing footer. Managed in the admin panel. */
export const featuredOn = pgTable(
  "featured_on",
  {
    id: id(),
    /** Shown in the admin list and used as the image's alt text. */
    name: text("name").notNull().default(""),
    href: text("href").notNull(),
    /** An https image address, or inline <svg>…</svg> markup. */
    imgSrc: text("img_src").notNull(),
    alt: text("alt").notNull().default(""),
    rel: text("rel").notNull().default("noopener noreferrer"),
    width: integer("width").notNull().default(120),
    height: integer("height").notNull().default(40),
    /** Lower numbers show first. */
    position: integer("position").notNull().default(0),
    /** Inactive badges stay in the admin list but are not shown on the site. */
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("featured_on_active_position").on(t.active, t.position)],
);

export type FeaturedOnRow = typeof featuredOn.$inferSelect;

/** Free tool uses per visitor per day. The key is the tool, the UTC day and a hash of the visitor's IP. No IP is stored. */
export const toolUsage = pgTable("tool_usage", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Each free AI visibility check that the visitor unlocked with their name and email. Shown on the admin Reports page. */
export const visibilityReportLeads = pgTable("visibility_report_leads", {
  id: id(),
  firstName: text("first_name").notNull(),
  email: text("email").notNull(),
  /** The checked address as the checker normalised it (for example https://example.com). */
  origin: text("origin").notNull(),
  /** The bare host (example.com), so a domain's checks group together. */
  domain: text("domain").notNull(),
  /** Hash of the visitor's IP, so the same visitor is not asked again for a domain they already unlocked. */
  visitorHash: text("visitor_hash").notNull(),
  createdAt: createdAt(),
}, (t) => [index("visibility_report_leads_domain").on(t.domain, t.visitorHash)]);
