"use server";

import { isBlogTicket, PHASE_1_MESSAGE } from "@/lib/blog-scope";
import { googleCredential } from "@/lib/integrations/google-credential";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { Db } from "@/db";
import type { JobType, TicketStatus, TicketType } from "@/db/schema";
import { TICKET_STATUSES, TICKET_TYPES } from "@/db/schema";
import { createSession, destroySession, hashPassword, requireAdmin, requireSite, requireSiteAdmin, requireUser, verifyPassword } from "@/lib/auth";
import { AI_UNAVAILABLE } from "@/lib/ai-messages";
import { notifyAdminsOfSignup } from "@/lib/signup-notice";
import { enrollNewUser } from "@/lib/lifecycle/enroll";
import { loadPlatformAi, savePlatformAi } from "@/lib/platform-ai";
import { decryptSecrets, encryptSecrets, randomToken, sha256 } from "@/lib/crypto";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { appUrl } from "@/lib/publishers/render";
import { ensureBlogCover, saveCtaImage } from "@/lib/blog-cover-store";
import { enqueue, stopJob } from "@/lib/jobs/queue";
import { buildContext, nextTicketNumber, splitList } from "@/lib/agents/context";
import { createLlm, listModels, type ModelInfo } from "@/lib/llm";
import { gscTest } from "@/lib/integrations/gsc";
import { commitFilesToBranch, findPostFolder, githubInstallationRepos, openFilePullRequest, pullRequestNumber, pullRequestStatus, readRepoFile } from "@/lib/integrations/github-app";
import { isSafePageFilePath, pageContentMarkdown, pageFileFor, withPageFile } from "@/lib/integrations/page-files";
import { toMarkdown } from "@/lib/blog/store";
import { checkServiceAccountKey } from "@/lib/integrations/gsc-key";
import { signupColumns } from "@/lib/signup-capture";
import { scanSite } from "@/lib/integrations/site-scan";
import { saveSitemapPages } from "@/lib/agents/inventory";
import { isPlatform, PLATFORM_LABEL, type PlatformInfo } from "@/lib/platform";
import { detectMarkdownFormat, isMarkdownFormat, type MarkdownFormatInfo } from "@/lib/markdown-format";
import { WpError, assertPublicAddress, wpBase, wpTest } from "@/lib/publishers/wordpress";
import { recordAiUsage } from "@/lib/usage";
import { assertSiteSlot, PLAN_ENGINES, siteLimits } from "@/lib/plans";
import { explainShortfall, refundSiteCredits, spendSiteCredits } from "@/lib/billing/credits";
import { CREDIT_COST, isPaidPlan } from "@/lib/credits";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { askChatGpt, askGemini } from "@/lib/integrations/ai-assistants";
import { checkPromptRound, engineKeys, engineRuns, runsPerPrompt, ticketForPrompt } from "@/lib/agents/ai-prompts";
import { suggestFromScan } from "@/lib/profile-suggest";
import { describeCompetitor, discoverCompetitors, type CompetitorCandidate } from "@/lib/competitor-discovery";
import { billingConfigured, startCheckout } from "@/lib/billing/stripe";
import { isPageUrl, livePages } from "@/lib/agents/content-context";
import { refreshApprovedFacts } from "@/lib/agents/facts-refresh";
import { ga4Test } from "@/lib/integrations/ga4";
import { autocompleteIdeas, bingTest } from "@/lib/integrations/keywords-free";
import { fetchSerp, resolveSerpProvider } from "@/lib/integrations/serp";
import { takeSiteScreenshot } from "@/lib/integrations/screenshots";
import type { SuggestResult } from "@/components/forms";
import { dataforseoTest } from "@/lib/integrations/dataforseo";
import { posthogTest } from "@/lib/integrations/posthog";
import { parseFaqText, withFaqSchema } from "@/lib/faq-text";
import { isApproved, markJoined } from "@/lib/waitlist";
import { CMS_TYPES, DEFAULT_MODELS, LLM_TASKS, SCREENSHOT_PROVIDERS, SERP_PROVIDERS, WRITING_SKILL_MAX_CHARS, countryCode, type AnalyticsProvider, type LlmTask, type ScreenshotProvider, type SerpProvider, type SiteConfig, defaultSiteConfig, getCmsType, withDefaults, type LlmProvider, type SiteSecrets } from "@/lib/site-config";

export type FormState = { ok?: boolean; message?: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Reads "HH:MM" (24-hour, UTC) from a time field. Anything unreadable keeps 04:30 UTC. */
function utcTime(v: string): { hourUtc: number; minuteUtc: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return { hourUtc: 4, minuteUtc: 30 };
  return { hourUtc: Math.min(23, Number(m[1])), minuteUtc: Math.min(59, Number(m[2])) };
}

const num = (fd: FormData, k: string, d: number) => {
  const v = Number(fd.get(k));
  return Number.isFinite(v) && fd.get(k) !== "" && fd.get(k) !== null ? v : d;
};
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

function normalizeUrl(u: string) {
  const withProto = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  const url = new URL(withProto);
  return url.origin;
}

/**
 * The site's real (canonical) origin: follows redirects such as example.com -> www.example.com,
 * so internal links and the one-domain QA check use the domain the site really serves.
 */
async function canonicalOrigin(origin: string): Promise<string> {
  try {
    const res = await fetch(origin, { redirect: "follow", signal: AbortSignal.timeout(10_000), headers: { "user-agent": "Mozilla/5.0 AgenticSEO" } });
    const final = new URL(res.url || origin);
    const bare = (h: string) => h.replace(/^www\./, "");
    // Only accept a move between www and non-www (or http to https) on the same domain.
    return bare(final.hostname) === bare(new URL(origin).hostname) ? final.origin : origin;
  } catch {
    return origin;
  }
}

// ---------------- Auth ----------------

export async function signupAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ name: z.string().min(1, "Enter your name"), email: z.email("Enter a valid email"), password: z.string().min(8, "Use 8 or more characters") })
    .safeParse({ name: str(fd, "name"), email: str(fd, "email").toLowerCase(), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };
  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "signup");
  if (captcha) return { message: captcha };
  const db = await getDb();
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, parsed.data.email));
  if (exists) return { message: "An account with this email exists. Log in instead." };
  if (!(await isApproved(parsed.data.email))) return { message: "This email is not approved yet. Join the waitlist first." };
  const [user] = await db
    .insert(schema.users)
    .values({ name: parsed.data.name, email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password), ...(await signupColumns("password")) })
    .returning({ id: schema.users.id });
  await markJoined(parsed.data.email);
  await notifyAdminsOfSignup(parsed.data.email, parsed.data.name);
  await enrollNewUser(db, user.id).catch((e) => console.error("[lifecycle] could not start the onboarding emails", e));
  await createSession(user.id);
  redirect("/onboarding");
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "login");
  if (captcha) return { message: captcha };
  const db = await getDb();
  const email = str(fd, "email").toLowerCase();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email));
  if (!user || !(await verifyPassword(String(fd.get("password") ?? ""), user.passwordHash))) {
    return { message: "Email or password is not correct." };
  }
  if (user.disabled) return { message: "This account is disabled. Contact the AgenticSEO team." };
  await createSession(user.id);
  redirect("/sites");
}

const RESET_MINUTES = 60;

export type ResetRequestState = (FormState & { devLink?: string }) | null;

export async function requestPasswordResetAction(_: ResetRequestState, fd: FormData): Promise<ResetRequestState> {
  const email = str(fd, "email").toLowerCase();
  if (!email.includes("@")) return { message: "Enter your email." };
  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "password_reset");
  if (captcha) return { message: captcha };
  const db = await getDb();
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  // Same answer whether or not the account exists, so the form cannot be used to find accounts.
  const done = { ok: true, message: `If an account exists for ${email}, a reset link is on its way. It works for ${RESET_MINUTES} minutes.` };
  if (!user) return done;

  const token = randomToken();
  await db.insert(schema.passwordResets).values({
    id: sha256(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
  });
  const link = `${appUrl()}/reset-password?token=${token}`;

  if (emailConfigured()) {
    await sendMail(
      brandedEmail({
        to: email,
        subject: "Reset your AgenticSEO password",
        heading: "Reset your password",
        paragraphs: [
          "Someone asked to reset the password for this account.",
          `Open this link to set a new password. It works for ${RESET_MINUTES} minutes.`,
        ],
        button: { label: "Set a new password", href: link },
        footer: ["If you did not ask for this, ignore this email. Your password stays the same."],
      }),
    );
    return done;
  }
  console.log(`[agentic-seo] Password reset link for ${email}: ${link}`);
  if (process.env.NODE_ENV !== "production") {
    return { ok: true, message: "No email service is set up, so here is the reset link (development only):", devLink: link };
  }
  return done;
}

export async function resetPasswordAction(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { message: "Use 8 or more characters." };
  if (password !== String(fd.get("confirm") ?? "")) return { message: "The two passwords are not the same." };
  const db = await getDb();
  const [reset] = await db.select().from(schema.passwordResets).where(eq(schema.passwordResets.id, sha256(token))).limit(1);
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
    return { message: "This link is not valid or has expired. Ask for a new one." };
  }
  await db.update(schema.users).set({ passwordHash: await hashPassword(password) }).where(eq(schema.users.id, reset.userId));
  await db.update(schema.passwordResets).set({ usedAt: new Date() }).where(eq(schema.passwordResets.userId, reset.userId));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, reset.userId));
  redirect("/login?reset=1");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

// ---------------- Sites ----------------

/** Returns a message when this account already has a site for the same address. Compared by the canonical origin, so www and trailing slashes do not matter. */
async function duplicateSiteMessage(db: Db, ownerId: string, siteUrl: string): Promise<string | null> {
  const [existing] = await db.select({ id: schema.sites.id, name: schema.sites.name }).from(schema.sites).where(and(eq(schema.sites.ownerId, ownerId), eq(schema.sites.siteUrl, siteUrl))).limit(1);
  if (!existing) return null;
  return `You already have a site for ${new URL(siteUrl).hostname.replace(/^www\./, "")}${existing.name ? ` (${existing.name})` : ""}. Open it from Your sites instead.`;
}

/**
 * First-time setup: runs keyword research once with the business facts just saved. When that research job finishes,
 * the job queue starts the AI prompt check (see chainFirstPromptCheck in lib/jobs/queue.ts). The weekly schedule would
 * otherwise wait for days. A failure here must not stop site creation.
 */
async function queueFirstPromptCheck(db: Db, siteId: string, config: SiteConfig) {
  if (!config.aiVisibility.enabled) return;
  await enqueue(db, siteId, "research", { firstSetup: true }, "manual").catch((e: Error) => console.error("[site-setup] could not queue the first keyword research:", e.message));
}

export async function createSiteAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(fd, "name");
  let siteUrl: string;
  try {
    siteUrl = await canonicalOrigin(normalizeUrl(str(fd, "siteUrl")));
  } catch {
    return { message: "Enter a valid website URL." };
  }
  if (!name) return { message: "Enter a site name." };
  const cmsType = "manual";
  const db = await getDb();
  const duplicate = await duplicateSiteMessage(db, user.id, siteUrl);
  if (duplicate) return { message: duplicate };
  try {
    await assertSiteSlot(db, user.id);
  } catch (e) {
    return { message: (e as Error).message };
  }
  const config = defaultSiteConfig();
  config.gsc.property = `sc-domain:${new URL(siteUrl).hostname.replace(/^www\./, "")}`;
  config.markdownFormat = { id: detectMarkdownFormat(siteUrl), source: "detected" };
  // Reads the website first, so the business details, competitors and platform are already filled in.
  await prefillFromWebsite(db, config, siteUrl);
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name, siteUrl, cmsType, config })
    .returning();
  // Reads the sitemap too, so the page list is ready for the first audit and prompts. A failure must not stop the new site.
  await saveSitemapPages({ db, site, log: () => {} }).catch((e: Error) => console.error("[create-site] could not read the sitemap:", e.message));
  await queueFirstPromptCheck(db, site.id, config);
  redirect(`/sites/${site.id}/settings/general?welcome=1`);
}

/**
 * A new site starts with what its website says: platform, business details, competitors, CTAs and market.
 * The AI fills the business details when the platform has an AI key. Best effort: a failure leaves the fields empty, and the user can fill them in.
 */
async function prefillFromWebsite(db: Db, config: SiteConfig, siteUrl: string) {
  const scan = await scanSite(siteUrl).catch(() => null);
  if (!scan) return;
  if (scan.platform.id) config.platform = { id: scan.platform.id, source: "detected", confidence: scan.platform.confidence || "medium", signals: scan.platform.signals };
  const ai = await loadPlatformAi(db).catch(() => null);
  if (!ai?.keys.llmApiKey || !scan.pages.length) return;
  const suggestion = await suggestFromScan(createLlm({ ...defaultSiteConfig(), llm: ai.llm }, { llmApiKey: ai.keys.llmApiKey }), scan, {}).catch((e: Error) => {
    console.error("[create-site] could not read the business details:", e.message);
    return null;
  });
  if (!suggestion) return;
  for (const k of ONBOARDING_BUSINESS_KEYS) {
    const value = suggestion.business[k]?.trim();
    if (value && !config.business[k]?.trim()) config.business[k] = value;
  }
  config.ctas = suggestion.ctas;
  config.conversionUrls = suggestion.conversionUrls;
  if (suggestion.market.locationName) config.market.locationName = suggestion.market.locationName;
  if (suggestion.market.languageCode) config.market.languageCode = suggestion.market.languageCode;
}

// ---------------- Onboarding (after sign-up) ----------------

const ONBOARDING_BUSINESS_KEYS = ["description", "audience", "products", "productFacts", "prohibitedClaims", "voice", "bannedPhrases", "competitors", "seedTopics", "avoidTopics", "docPages"] as const;

/** Onboarding step 1: reads the website. No AI key needed. Returns what the page itself says. */
export async function onboardingScanAction(rawUrl: string): Promise<{ ok: boolean; message?: string; scan?: { url: string; name: string; description: string; language: string; pagesRead: number; platform: { id: string; confidence: string; signals: string[] } } }> {
  await requireUser();
  let siteUrl: string;
  try {
    siteUrl = await canonicalOrigin(normalizeUrl(rawUrl));
  } catch {
    return { ok: false, message: "Enter your website address, for example example.com." };
  }
  try {
    const scan = await scanSite(siteUrl);
    const name = scan.title.split("|")[0].split(" - ")[0].trim().slice(0, 60) || new URL(scan.url).hostname.replace(/^www\./, "");
    return { ok: true, scan: { url: scan.url, name, description: scan.metaDescription, language: scan.htmlLang || "en", pagesRead: scan.pages.length, platform: scan.platform } };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/**
 * The platform from a form that sends `platform` (the final choice) and `platformDetected` (what we found).
 * A choice that matches the detection stays "detected"; any other choice is "manual" and detection never overwrites it.
 */
function platformFromForm(fd: FormData, current: PlatformInfo | undefined): PlatformInfo {
  const chosen = str(fd, "platform");
  const detected = str(fd, "platformDetected");
  if (!isPlatform(chosen)) return { id: "", source: "", confidence: "", signals: [] };
  if (chosen === detected || (current?.source === "detected" && chosen === current.id)) {
    const signals = str(fd, "platformSignals").split("\n").map((l) => l.trim().slice(0, 120)).filter(Boolean).slice(0, 6);
    return { id: chosen, source: "detected", confidence: str(fd, "platformConfidence") === "high" ? "high" : "medium", signals: signals.length ? signals : (current?.signals ?? []) };
  }
  return { id: chosen, source: "manual", confidence: "", signals: [] };
}

/** The Markdown format from the General form. A choice that matches what we detect stays "detected"; any other choice is "manual". */
function markdownFormatFromForm(fd: FormData, siteUrl: string, current: MarkdownFormatInfo | undefined): MarkdownFormatInfo {
  const chosen = str(fd, "markdownFormat");
  if (!isMarkdownFormat(chosen)) return current ?? { id: detectMarkdownFormat(siteUrl), source: "detected" };
  if (chosen === detectMarkdownFormat(siteUrl)) return { id: chosen, source: "detected" };
  return { id: chosen, source: "manual" };
}

/** Settings: reads the website again and saves the platform it finds. Replaces a manual choice, because the user asked for it. */
export async function detectPlatformAction(siteId: string, _: FormState, _fd: FormData): Promise<FormState> {
  const { raw: site } = await requireSite(siteId);
  const scan = await scanSite(site.siteUrl).catch((e: Error) => e);
  if (scan instanceof Error) return { message: scan.message };
  if (!scan.platform.id) return { message: "We could not tell which platform this site uses. Choose it from the list." };
  const db = await getDb();
  const config = withDefaults(site.config);
  config.platform = { id: scan.platform.id, source: "detected", confidence: scan.platform.confidence || "medium", signals: scan.platform.signals };
  if (config.markdownFormat.source !== "manual") config.markdownFormat = { id: detectMarkdownFormat(site.siteUrl), source: "detected" };
  await db.update(schema.sites).set({ config }).where(eq(schema.sites.id, site.id));
  // Reads the sitemap too, so the audit knows the site's pages and skips the ones that redirect elsewhere.
  await saveSitemapPages({ db, site, log: () => {} }).catch((e: Error) => console.error("[detect-platform] could not read the sitemap:", e.message));
  revalidatePath(`/sites/${siteId}`, "layout");
  return { message: `Detected ${PLATFORM_LABEL[scan.platform.id]}.`, ok: true };
}

/** Admin: reads a site's website and saves the platform it finds, for sites created before detection existed. */
export async function adminDetectPlatformAction(siteId: string) {
  await requireAdmin();
  const db = await getDb();
  const [site] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteId)).limit(1);
  if (!site) return;
  const config = withDefaults(site.config);
  const scan = await scanSite(site.siteUrl).catch(() => null);
  const found = scan?.platform ?? { id: "" as const, confidence: "" as const, signals: [] };
  const next = found.id ? { id: found.id, source: "detected" as const, confidence: found.confidence || ("medium" as const), signals: found.signals } : config.platform.source === "manual" ? config.platform : { id: "" as const, source: "" as const, confidence: "" as const, signals: ["Could not tell from the page code."] };
  await db.update(schema.sites).set({ config: { ...config, platform: next } }).where(eq(schema.sites.id, site.id));
  revalidatePath("/admin/sites");
}

/** Onboarding competitor step: finds the brands that compete with the business and keeps the ones whose website opens. */
export async function onboardingCompetitorsAction(siteUrl: string, business: { description?: string; audience?: string; products?: string; competitors?: string }): Promise<{ ok: boolean; message?: string; competitors: CompetitorCandidate[] }> {
  await requireUser();
  const db = await getDb();
  const ai = await loadPlatformAi(db);
  if (!ai?.keys.llmApiKey) return { ok: false, message: "We could not look up competitors automatically right now. Add them yourself below.", competitors: [] };
  try {
    const llm = createLlm({ ...defaultSiteConfig(), llm: ai.llm }, { llmApiKey: ai.keys.llmApiKey });
    const competitors = await discoverCompetitors(llm, { siteUrl, description: business.description ?? "", audience: business.audience ?? "", products: business.products ?? "", known: business.competitors });
    return { ok: true, competitors, message: competitors.length ? undefined : "We could not find competitors. Add them yourself below." };
  } catch {
    return { ok: false, message: "We could not look up competitors right now. Try again, or add them yourself below.", competitors: [] };
  }
}

/** Onboarding competitor step: checks one competitor the user typed and reads its description. */
export async function onboardingAddCompetitorAction(rawUrl: string): Promise<{ ok: boolean; message?: string; competitor?: CompetitorCandidate }> {
  await requireUser();
  const c = await describeCompetitor(rawUrl);
  if (!c) return { ok: false, message: "We could not open that website. Check the address." };
  return { ok: true, competitor: c };
}

/** Onboarding final step: creates the site from the business answers. The AI key is set by an admin. */
export async function onboardingAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  let siteUrl: string;
  try {
    siteUrl = await canonicalOrigin(normalizeUrl(str(fd, "siteUrl")));
  } catch {
    return { message: "Enter your website address, for example example.com." };
  }
  const description = str(fd, "description");
  if (!description) return { message: "Describe what the business does." };
  if (!["free", "starter", "pro"].includes(str(fd, "plan"))) return { message: "Choose a plan to continue." };

  const config = defaultSiteConfig();
  const host = new URL(siteUrl).hostname.replace(/^www\./, "");
  const name = str(fd, "name") || host;
  config.gsc.property = `sc-domain:${host}`;
  for (const k of ONBOARDING_BUSINESS_KEYS) config.business[k] = str(fd, k);
  config.business.products = config.business.products || name;
  config.platform = platformFromForm(fd, undefined);
  config.markdownFormat = { id: detectMarkdownFormat(siteUrl), source: "detected" };
  const db = await getDb();
  const duplicate = await duplicateSiteMessage(db, user.id, siteUrl);
  if (duplicate) return { message: duplicate };
  try {
    await assertSiteSlot(db, user.id);
  } catch (e) {
    return { message: (e as Error).message };
  }
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name, siteUrl, cmsType: "manual", config, secrets: encryptSecrets({}) })
    .returning();
  // Reads the sitemap now, so the page list is ready before the first audit. A failure must not stop onboarding.
  await saveSitemapPages({ db, site, log: () => {} }).catch((e: Error) => console.error("[onboarding] could not read the sitemap:", e.message));
  await queueFirstPromptCheck(db, site.id, config);
  const plan = str(fd, "plan");
  const home = `/sites/${site.id}?welcome=1`;
  // A paid plan goes to Stripe Checkout first and comes back to the new site. Free goes straight in.
  if (isPaidPlan(plan) && billingConfigured()) {
    let checkout: string | null = null;
    try {
      checkout = await startCheckout(db, user.id, plan, home);
    } catch (e) {
      // The site is already created. Do not lose it to a 500: go in on the free plan, and the plan page can retry the purchase.
      console.error("[onboarding] could not start the Stripe checkout:", (e as Error).message);
    }
    if (checkout) redirect(checkout);
    redirect(`/account/plan?billing=failed`);
  }
  redirect(home);
}

/** Lists the models of a provider for the platform's AI settings (a saved key is used when the provider is unchanged). Admins only. */
export async function adminListModelsAction(input: { provider: LlmProvider; apiKey?: string; baseUrl?: string }): Promise<{ ok: boolean; message?: string; models?: ModelInfo[] }> {
  await requireAdmin();
  const db = await getDb();
  const saved = await loadPlatformAi(db);
  const key = input.apiKey?.trim() || (saved && saved.llm.provider === input.provider ? saved.keys.llmApiKey : "") || "";
  if (!key) return { ok: false, message: "Enter the API key, then load the models." };
  try {
    const models = await listModels(input.provider, key, input.baseUrl?.trim() || saved?.llm.baseUrl || "");
    return { ok: true, models, message: `${models.length} models available for this key.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Tests the platform's AI settings with a one-word prompt. Values typed in the form win over saved ones. Admins only. */
export async function adminTestAiAction(fd?: FormData): Promise<FormState> {
  await requireAdmin();
  const db = await getDb();
  const saved = await loadPlatformAi(db);
  const form = (k: string) => (fd ? str(fd, k) : "");
  const provider = (form("provider") || saved?.llm.provider || "anthropic") as LlmProvider;
  const sameProvider = saved ? provider === saved.llm.provider : false;
  const key = form("llmApiKey") || (sameProvider ? saved?.keys.llmApiKey : "") || "";
  if (!key) return { ok: false, message: "Enter an API key first." };
  const config = defaultSiteConfig();
  config.llm = {
    provider,
    model: form("model") || (sameProvider ? saved!.llm.model : DEFAULT_MODELS[provider]),
    baseUrl: form("baseUrl") || (sameProvider ? saved!.llm.baseUrl : ""),
    taskModels: {},
  };
  try {
    const out = await createLlm(config, { llmApiKey: key }).text({
      system: "Reply with the single word OK.",
      prompt: "Say OK.",
      maxTokens: 2000,
      effort: "low",
    });
    return { ok: true, message: `The model answered: ${out.trim().slice(0, 40) || "(empty)"}.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Saves the profile name. */
export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(fd, "name").slice(0, 80);
  if (!name) return { message: "Enter your name." };
  const db = await getDb();
  await db.update(schema.users).set({ name }).where(eq(schema.users.id, user.id));
  revalidatePath("/account/profile", "page");
  revalidatePath("/sites", "layout");
  return { ok: true, message: "Saved." };
}

/** Changes the password after checking the current one. */
export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const again = String(fd.get("again") ?? "");
  if (next.length < 8) return { message: "Use 8 or more characters for the new password." };
  if (next !== again) return { message: "The new passwords do not match." };
  const db = await getDb();
  const [row] = await db.select({ passwordHash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  if (!row) return { message: "Your account could not be found. Sign in again." };
  // An account that signs in with an emailed code has no password yet (empty hash), so there is no current password to check.
  const hadPassword = !!row.passwordHash;
  if (hadPassword && !(await verifyPassword(current, row.passwordHash))) return { message: "The current password is not correct." };
  await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, user.id));
  return { ok: true, message: hadPassword ? "Password changed." : "Password set. You can still sign in with an emailed code." };
}

/** Saves the platform's AI model and keys. Every site uses them. A blank key keeps the saved one. Admins only. */
export async function adminSaveAiAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const db = await getDb();
  const current = await loadPlatformAi(db);
  const provider = str(fd, "provider") as LlmProvider;
  if (!["anthropic", "openai", "gemini", "openai_compatible"].includes(provider)) return { message: "Pick a provider." };
  const taskModels: Partial<Record<LlmTask, string>> = {};
  for (const t of LLM_TASKS) {
    const m = str(fd, `taskModel_${t.id}`);
    if (m) taskModels[t.id] = m;
  }
  const providerChanged = current ? current.llm.provider !== provider : false;
  const llmApiKey = str(fd, "llmApiKey") || (providerChanged ? undefined : current?.keys.llmApiKey);
  const aiDefaults = defaultSiteConfig().aiVisibility;
  await savePlatformAi(db, {
    llm: { provider, model: str(fd, "model") || DEFAULT_MODELS[provider], baseUrl: str(fd, "baseUrl"), taskModels },
    models: { chatgpt: str(fd, "aiChatgptModel") || aiDefaults.chatgptModel, gemini: str(fd, "aiGeminiModel") || aiDefaults.geminiModel },
    keys: {
      llmApiKey,
      openaiKey: str(fd, "openaiKey") || current?.keys.openaiKey,
      geminiKey: str(fd, "geminiKey") || current?.keys.geminiKey,
    },
  });
  revalidatePath("/admin/ai");
  revalidatePath("/sites", "layout");
  return { ok: true, message: "Saved. Every site uses these AI settings now." };
}

/** Disables or enables an account. A disabled account is logged out, cannot log in, and its scheduled jobs stop. Admins only. */
export async function adminSetAccountDisabledAction(userId: string, disabled: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id) return;
  const db = await getDb();
  await db.update(schema.users).set({ disabled }).where(eq(schema.users.id, userId));
  if (disabled) await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
  revalidatePath("/admin/users");
}

export async function deleteSiteAction(siteId: string) {
  const { site } = await requireSiteAdmin(siteId);
  const db = await getDb();
  await db.delete(schema.sites).where(eq(schema.sites.id, site.id));
}

/** Saves one settings section. Secret fields keep their old value when left empty. */
export async function saveSettingsAction(siteId: string, section: string, _: FormState, fd: FormData): Promise<FormState> {
  // The stored site: AI settings belong to the platform and are saved by an admin.
  const { raw: site } = await requireSite(siteId);
  const db = await getDb();
  const config = withDefaults(site.config);
  const secrets: SiteSecrets = decryptSecrets(site.secrets);
  const patch: Partial<typeof schema.sites.$inferInsert> = {};
  let notice = "";
  const setSecret = (key: Exclude<keyof SiteSecrets, "cms" | "googleOAuth" | "githubApp">, formKey: string) => {
    const v = String(fd.get(formKey) ?? "").trim();
    if (fd.get(`${formKey}__clear`) === "on") delete secrets[key];
    else if (v) secrets[key] = v;
  };

  switch (section) {
    case "general": {
      try {
        const typed = normalizeUrl(str(fd, "siteUrl"));
        patch.siteUrl = await canonicalOrigin(typed);
        if (patch.siteUrl !== typed) notice = `Saved. ${typed} redirects to ${patch.siteUrl}, so the agents use ${patch.siteUrl} for every internal link.`;
      } catch {
        return { message: "Enter a valid website URL." };
      }
      patch.name = str(fd, "name") || site.name;
      config.market.locationName = str(fd, "locationName") || config.market.locationName;
      config.market.languageCode = str(fd, "languageCode") || config.market.languageCode;
      config.platform = platformFromForm(fd, config.platform);
      config.markdownFormat = markdownFormatFromForm(fd, patch.siteUrl ?? site.siteUrl, config.markdownFormat);
      break;
    }
    case "business": {
      for (const k of Object.keys(config.business) as (keyof typeof config.business)[]) config.business[k] = str(fd, k);
      config.business.writingSkill = config.business.writingSkill.slice(0, WRITING_SKILL_MAX_CHARS);
      break;
    }
    case "conversions": {
      const labels = fd.getAll("ctaLabel").map(String);
      const urls = fd.getAll("ctaUrl").map(String);
      config.ctas = labels.map((label, i) => ({ label: label.trim(), url: (urls[i] ?? "").trim() })).filter((c) => c.label && c.url);
      config.conversionUrls = str(fd, "conversionUrls")
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      break;
    }
    case "analytics": {
      // Which source conversions come from: GA4 when a GA4 property ID is set, else PostHog when a project ID is set.
      const provider: AnalyticsProvider = str(fd, "ga4PropertyId") ? "ga4" : str(fd, "posthogProjectId") ? "posthog" : "none";
      config.analytics = {
        provider,
        ga4PropertyId: str(fd, "ga4PropertyId").replace(/^properties\//, ""),
        ga4ConversionEvent: str(fd, "ga4ConversionEvent"),
      };
      config.posthog.host = str(fd, "posthogHost") || config.posthog.host;
      config.posthog.projectId = str(fd, "posthogProjectId");
      config.posthog.conversionEvent = str(fd, "posthogConversionEvent");
      setSecret("posthogApiKey", "posthogApiKey");
      if (fd.get("githubApp__disconnect") === "on") delete secrets.githubApp;
      if (provider === "ga4" && !googleCredential(secrets))
        return { message: "Google Analytics 4 needs a Google connection. Connect Google in the Search Console section first." };
      break;
    }
    case "aiVisibility": {
      const count = num(fd, "aiPromptCount", 5);
      config.aiVisibility = {
        enabled: bool(fd, "aiEnabled"),
        promptCount: [5, 10, 20, 30, 50].includes(count) ? count : 5,
        runsPerPrompt: Math.min(10, Math.max(1, num(fd, "aiRuns", 3))),
        engines: { chatgpt: bool(fd, "aiChatgpt"), gemini: bool(fd, "aiGemini") },
        chatgptModel: config.aiVisibility.chatgptModel,
        geminiModel: config.aiVisibility.geminiModel,
        maxTicketsPerRun: Math.min(10, Math.max(0, num(fd, "aiMaxTickets", 3))),
      };
      break;
    }
    case "keywords": {
      config.keywords = { autocomplete: bool(fd, "kwAutocomplete"), bing: bool(fd, "kwBing"), dataforseo: bool(fd, "kwDataforseo") };
      setSecret("bingApiKey", "bingApiKey");
      break;
    }
    case "serp": {
      const provider = str(fd, "serpProvider") as SerpProvider;
      if (!SERP_PROVIDERS.some((p) => p.id === provider)) return { message: "Pick a search results service." };
      config.serp = { provider };
      setSecret("serpapiKey", "serpapiKey");
      setSecret("serperKey", "serperKey");
      setSecret("braveKey", "braveKey");
      break;
    }
    case "gsc": {
      config.gsc.property = str(fd, "gscProperty");
      // The key comes from an uploaded .json file or from the paste box.
      const file = fd.get("gscKeyFile");
      const fromFile = file instanceof File && file.size > 0 ? await file.text() : "";
      const sa = fromFile || str(fd, "gscServiceAccountJson");
      if (fd.get("googleOAuth__disconnect") === "on") delete secrets.googleOAuth;
      if (fd.get("gscServiceAccountJson__clear") === "on") {
        delete secrets.gscServiceAccountJson;
        config.gsc.clientEmail = "";
      } else if (sa) {
        if (fromFile && file instanceof File && file.size > 100_000) return { message: "That file is too large to be a Google key." };
        const check = checkServiceAccountKey(sa);
        if (!check.ok) return { message: check.error };
        secrets.gscServiceAccountJson = check.json;
        config.gsc.clientEmail = check.email;
      }
      break;
    }
    case "dataforseo": {
      // The login is not secret: it shows in a normal field, and an empty field removes it.
      const login = str(fd, "dataforseoLogin");
      if (login) secrets.dataforseoLogin = login;
      else delete secrets.dataforseoLogin;
      setSecret("dataforseoPassword", "dataforseoPassword");
      break;
    }
    case "publishing": {
      const target = str(fd, "cmsType");
      if (target === "manual") {
        patch.cmsType = "manual";
        break;
      }
      if (target !== "wordpress") return { message: "Pick where finished articles go." };
      let url: string;
      try {
        url = wpBase(str(fd, "wpUrl"));
        assertPublicAddress(url, process.env.NODE_ENV === "production");
      } catch (e) {
        return { message: e instanceof WpError ? e.message : "Enter the address of your WordPress site, for example https://example.com." };
      }
      const user = str(fd, "wpUser");
      if (!user) return { message: "Enter the WordPress username." };
      const saved = { ...(secrets.cms ?? {}) };
      const typed = String(fd.get("wpAppPassword") ?? "").trim();
      if (fd.get("wpAppPassword__clear") === "on") delete saved.appPassword;
      else if (typed) saved.appPassword = typed;
      const authMode = str(fd, "wpAuthMode") === "login" ? "login" : "app";
      if (!saved.appPassword) return { message: authMode === "login" ? "Enter the WordPress login password." : "Enter the application password. Create it in WordPress under Users > Profile > Application Passwords." };
      secrets.cms = saved;
      config.cms = { ...config.cms, url, user, authMode };
      patch.cmsType = "wordpress";
      notice = "Saved. Finished articles can now be sent to WordPress from the article page.";
      break;
    }
    case "screenshots": {
      const provider = str(fd, "screenshotProvider") as ScreenshotProvider;
      if (!SCREENSHOT_PROVIDERS.some((p) => p.id === provider)) return { message: "Pick a screenshot service." };
      config.screenshots = { provider };
      setSecret("screenshotoneAccessKey", "screenshotoneAccessKey");
      setSecret("microlinkApiKey", "microlinkApiKey");
      if (provider === "screenshotone" && !secrets.screenshotoneAccessKey) return { message: "Enter the ScreenshotOne access key, or pick another service." };
      break;
    }
    case "schedule": {
      config.schedule = {
        enabled: bool(fd, "enabled"),
        researchDay: num(fd, "researchDay", 1),
        auditDay: num(fd, "auditDay", 4),
        ...utcTime(str(fd, "utcTime")),
        ticketsPerResearch: Math.min(20, Math.max(1, num(fd, "ticketsPerResearch", 5))),
        auditTicketsMax: Math.min(20, Math.max(0, num(fd, "auditTicketsMax", 5))),
        writerAutoPickup: bool(fd, "writerAutoPickup"),
        articlesPerWeek: Math.min(50, Math.max(0, num(fd, "articlesPerWeek", 3))),
      };
      break;
    }
    case "qa": {
      config.qa = {
        maxReadingGrade: Math.min(16, Math.max(3, num(fd, "maxReadingGrade", 7))),
        minScore: Math.min(40, Math.max(0, num(fd, "minScore", 32))),
        maxRewrites: Math.min(10, Math.max(0, num(fd, "maxRewrites", 2))),
        banEmDash: bool(fd, "banEmDash"),
        minWords: Math.max(0, num(fd, "minWords", 1600)),
        minImages: Math.max(0, num(fd, "minImages", 1)),
      };
      break;
    }
    default:
      return { message: "Unknown section" };
  }

  await db
    .update(schema.sites)
    .set({ ...patch, config, secrets: encryptSecrets(secrets) })
    .where(eq(schema.sites.id, site.id));
  revalidatePath(`/sites/${site.id}`, "layout");
  if (notice) return { ok: true, message: notice };
  if (section === "business" || section === "conversions") {
    return { ok: true, message: "Saved. Tickets made before this change keep their old brief: use \"Rewrite briefs with current settings\" on the Ticket board." };
  }
  return { ok: true, message: "Saved." };
}

/**
 * Tests a connection. Values typed or uploaded in the form (not saved yet) win over saved values,
 * so the user can test before saving.
 */
export async function testConnectionAction(siteId: string, which: string, fd?: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  const form = (k: string) => (fd ? str(fd, k) : "");
  const formOr = (k: string, saved: string | undefined): string => form(k) || saved || "";
  try {
    switch (which) {
      case "gsc": {
        const property = formOr("gscProperty", config.gsc.property);
        const file = fd?.get("gscKeyFile");
        const raw = (file instanceof File && file.size > 0 ? await file.text() : "") || form("gscServiceAccountJson");
        let json = googleCredential(secrets);
        if (raw) {
          const check = checkServiceAccountKey(raw);
          if (!check.ok) return { message: check.error };
          json = check.json;
        }
        if (!property) return { message: "Enter the Search Console property (for example sc-domain:example.com)." };
        if (!json) return { message: "Connect with Google, or upload a service account .json key file." };
        const result = await gscTest(json, property);
        return { ok: true, message: raw ? `${result} Click Save to keep this key.` : result };
      }
      case "ga4": {
        const json = googleCredential(secrets);
        const property = formOr("ga4PropertyId", config.analytics.ga4PropertyId);
        if (!json) return { message: "Connect Google in the Search Console section first." };
        if (!property) return { message: "Enter the GA4 property ID." };
        return { ok: true, message: await ga4Test(json, property, formOr("ga4ConversionEvent", config.analytics.ga4ConversionEvent)) };
      }
      case "bing": {
        const key = formOr("bingApiKey", secrets.bingApiKey);
        if (!key) return { message: "Enter the Bing Webmaster API key." };
        const seed = splitList(config.business.seedTopics)[0] || site.name;
        return { ok: true, message: await bingTest(key, seed, config.market.languageCode, countryCode(config.market.locationName)) };
      }
      case "autocomplete": {
        const seed = splitList(config.business.seedTopics)[0] || site.name;
        const ideas = await autocompleteIdeas([seed], config.market.languageCode, countryCode(config.market.locationName));
        if (!ideas.length) return { message: "Google Autocomplete returned nothing. Try again later." };
        return { ok: true, message: `Works. ${ideas.length} ideas for "${seed}", for example: ${ideas.slice(0, 5).map((i) => i.keyword).join("; ")}` };
      }
      case "serp": {
        const provider = (form("serpProvider") || config.serp.provider) as SerpProvider;
        const testSecrets = {
          ...secrets,
          serpapiKey: formOr("serpapiKey", secrets.serpapiKey),
          serperKey: formOr("serperKey", secrets.serperKey),
          braveKey: formOr("braveKey", secrets.braveKey),
        };
        const testConfig = { ...config, serp: { provider } };
        const resolved = resolveSerpProvider(testConfig, testSecrets);
        if (!resolved) return { message: provider === "none" ? "Search results are off." : "No key for this service yet." };
        const keyword = splitList(config.business.seedTopics)[0] || site.name;
        const data = await fetchSerp(testConfig, testSecrets, keyword, resolved);
        return {
          ok: true,
          message: `Works with ${resolved}. Top results for "${keyword}": ${data?.results.slice(0, 3).map((r) => r.domain).join(", ") || "none"}${data?.questions.length ? `. People also ask: ${data.questions.length} questions` : ""}.`,
        };
      }
      case "chatgpt":
      case "gemini": {
        const key =
          which === "chatgpt"
            ? formOr("openaiKey", secrets.openaiKey) || (config.llm.provider === "openai" ? secrets.llmApiKey : "")
            : formOr("geminiKey", secrets.geminiKey) || (config.llm.provider === "gemini" ? secrets.llmApiKey : "");
        if (!key) return { message: `Enter the ${which === "chatgpt" ? "OpenAI" : "Gemini"} API key.` };
        const model = which === "chatgpt" ? formOr("aiChatgptModel", config.aiVisibility.chatgptModel) : formOr("aiGeminiModel", config.aiVisibility.geminiModel);
        const q = `What is ${new URL(site.siteUrl).hostname.replace(/^www\./, "")}?`;
        const a = which === "chatgpt" ? await askChatGpt(key, model, q, countryCode(config.market.locationName)) : await askGemini(key, model, q);
        const db = await getDb();
        recordAiUsage(db, { siteId: site.id }, "connection_test", {
          provider: which === "chatgpt" ? "openai" : "gemini",
          model: a.model,
          inputTokens: a.usage.inputTokens,
          outputTokens: a.usage.outputTokens,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          durationMs: 0,
        });
        return {
          ok: true,
          message: `Works with ${a.model}: ${a.searches} web search(es), ${a.citations.length} cited source(s), ${a.usage.inputTokens} in / ${a.usage.outputTokens} out tokens.`,
        };
      }
      case "wordpress": {
        const url = formOr("wpUrl", config.cms.url);
        const user = formOr("wpUser", config.cms.user);
        const appPassword = formOr("wpAppPassword", secrets.cms?.appPassword);
        if (!url || !user || !appPassword) return { message: "Enter the WordPress address, the username and the password first." };
        try {
          assertPublicAddress(wpBase(url), process.env.NODE_ENV === "production");
          const mode = (fd ? str(fd, "wpAuthMode") : config.cms.authMode) === "login" ? "login" : "app";
          return { ok: true, message: (await wpTest({ url, user, appPassword, mode })).message };
        } catch (e) {
          return { message: e instanceof WpError ? e.message : `Could not connect: ${(e as Error).message}` };
        }
      }
      case "dataforseo": {
        const login = formOr("dataforseoLogin", secrets.dataforseoLogin);
        const password = formOr("dataforseoPassword", secrets.dataforseoPassword);
        if (!login || !password) return { message: "Enter the DataForSEO login and password." };
        return { ok: true, message: await dataforseoTest({ login, password }) };
      }
      case "posthog": {
        const apiKey = formOr("posthogApiKey", secrets.posthogApiKey);
        const projectId = formOr("posthogProjectId", config.posthog.projectId);
        if (!apiKey || !projectId) return { message: "Enter the PostHog project ID and API key." };
        return {
          ok: true,
          message: await posthogTest(
            { host: formOr("posthogHost", config.posthog.host), projectId, apiKey },
            formOr("posthogConversionEvent", config.posthog.conversionEvent),
          ),
        };
      }
    }
    return { message: "Unknown connection" };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/**
 * Takes a test screenshot of the site's home page with the service on the form (saved or not).
 * Returns a small preview so the user can see the result.
 */
export async function testScreenshotAction(siteId: string, fd?: FormData): Promise<FormState & { image?: string }> {
  const { site } = await requireSite(siteId);
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  const provider = ((fd && str(fd, "screenshotProvider")) || config.screenshots.provider) as ScreenshotProvider;
  const testSecrets = {
    ...secrets,
    screenshotoneAccessKey: (fd && str(fd, "screenshotoneAccessKey")) || secrets.screenshotoneAccessKey,
    microlinkApiKey: (fd && str(fd, "microlinkApiKey")) || secrets.microlinkApiKey,
  };
  if (provider === "none") return { ok: true, message: "Screenshots are off. Articles get no images." };
  const started = Date.now();
  try {
    const shot = await takeSiteScreenshot({ ...config, screenshots: { provider } }, testSecrets, site.siteUrl);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    return {
      ok: true,
      message: `Took a screenshot of ${site.siteUrl} in ${secs} s (${Math.round(shot.data.length / 1024)} KB).${fd && str(fd, "screenshotProvider") !== config.screenshots.provider ? " Click Save to use this service." : ""}`,
      image: `data:${shot.mime};base64,${shot.data.toString("base64")}`,
    };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

// ---------------- AI suggestions for settings ----------------

/**
 * Reads the site's home page and key pages, and asks the site's AI model to suggest settings.
 * Returns suggestions only; the user reviews them and clicks Save.
 */
export async function suggestProfileAction(siteId: string): Promise<SuggestResult> {
  const { site } = await requireSite(siteId);
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.llmApiKey) return { ok: false, message: AI_UNAVAILABLE };
  try {
    const scan = await scanSite(site.siteUrl);
    if (!scan.pages.length) return { ok: false, message: `Could not read any text on ${site.siteUrl}.` };
    const db = await getDb();
    // The article file format is set from the website's address, not by the AI, so the refetch refreshes it here.
    // A format the user chose by hand is kept.
    if (config.markdownFormat.source !== "manual") {
      const detected = { id: detectMarkdownFormat(site.siteUrl), source: "detected" as const };
      if (detected.id !== config.markdownFormat.id || config.markdownFormat.source !== "detected") {
        await db.update(schema.sites).set({ config: { ...config, markdownFormat: detected } }).where(eq(schema.sites.id, site.id));
      }
    }
    const llm = createLlm(config, secrets, undefined, (u) => recordAiUsage(db, { siteId: site.id }, "settings_ai_fill", u));
    return { ok: true, suggestion: await suggestFromScan(llm, scan, config.business) };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/**
 * Onboarding: reads the website and fills the business details with AI, before the site exists.
 * Uses the platform's AI settings. The user checks the suggestions before the site is created.
 */
export async function onboardingSuggestAction(rawUrl: string, existing: Partial<SiteConfig["business"]>): Promise<SuggestResult> {
  await requireUser();
  let siteUrl: string;
  try {
    siteUrl = await canonicalOrigin(normalizeUrl(rawUrl));
  } catch {
    return { ok: false, message: "Enter your website address, for example example.com." };
  }
  const db = await getDb();
  const ai = await loadPlatformAi(db);
  if (!ai?.keys.llmApiKey) return { ok: false, message: "We could not read your site automatically right now. Fill in the details yourself." };
  try {
    const scan = await scanSite(siteUrl);
    if (!scan.pages.length) return { ok: false, message: `Could not read any text on ${siteUrl}.` };
    const llm = createLlm({ ...defaultSiteConfig(), llm: ai.llm }, { llmApiKey: ai.keys.llmApiKey });
    return { ok: true, suggestion: await suggestFromScan(llm, scan, existing) };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

// ---------------- Jobs ----------------

export async function runJobAction(siteId: string, type: JobType) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  // The performance audit reads Search Console. Do not start it without a connection.
  if (type === "audit" && !(googleCredential(decryptSecrets(site.secrets)) && withDefaults(site.config).gsc.property)) {
    throw new Error("Connect Search Console first (Settings > Search Console). The performance audit needs it.");
  }
  await enqueue(db, site.id, type, {}, "manual");
  revalidatePath(`/sites/${site.id}`, "layout");
  redirect(`/sites/${site.id}/activity`);
}

/**
 * Opens a GitHub pull request with this article as a markdown file in the site's one connected repository.
 * Returns the pull request URL. Only works when the GitHub App is connected and exactly one repository is picked.
 */
export async function createArticlePullRequestAction(siteId: string, articleId: string): Promise<string> {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.githubApp) throw new Error("Connect GitHub first (Settings > Integrations).");
  const repos = await githubInstallationRepos(secrets.githubApp.installationId);
  if (repos.names.length !== 1) {
    throw new Error("Pick exactly one repository on GitHub (Settings > Integrations) so AgenticSEO knows where to open the pull request.");
  }
  const [article] = await db
    .select()
    .from(schema.articles)
    .where(and(eq(schema.articles.id, articleId), eq(schema.articles.siteId, site.id)))
    .limit(1);
  if (!article) throw new Error("Article not found");
  const installationId = secrets.githubApp.installationId;
  const repo = repos.names[0];
  // Check the repo first. If a file for this article already exists, update it; if not, create a new one.
  const folder = await findPostFolder(installationId, repo);
  const [ticket] = await db
    .select({ type: schema.tickets.type, targetUrl: schema.tickets.targetUrl })
    .from(schema.tickets)
    .where(eq(schema.tickets.id, article.ticketId))
    .limit(1);
  // An improvement ticket names the page it changes: its address ends in the file name. Otherwise use the article's slug.
  const urlSlug = ticket?.type === "refresh" && ticket.targetUrl ? new URL(ticket.targetUrl, "https://site.invalid").pathname.split("/").filter(Boolean).pop() : undefined;
  const wantedName = `${urlSlug ?? article.slug}.md`;
  const existing = folder.all.find((f) => f.split("/").pop() === wantedName);

  let filePath: string;
  let sha: string | undefined;
  let date: string | undefined;
  let verb: "Update" | "Add";
  if (existing) {
    // Update in place: keep the file's date (and so its address and history).
    const current = await readRepoFile(installationId, repo, existing, folder.branch);
    if (!current) throw new Error(`${existing} disappeared from the repository. Try again.`);
    filePath = existing;
    sha = current.sha;
    date = current.text.match(/^date:\s*"?([^"\n]+?)"?\s*$/m)?.[1];
    verb = "Update";
  } else {
    if (!folder.dir) throw new Error("No post folder found in the repository. Add one post file under content/ first.");
    filePath = `${folder.dir}/${article.slug}.md`;
    verb = "Add";
  }

  // The images live in AgenticSEO's database, not in the repo. Copy each one into the repo (public/blog/<post>/) and
  // point the markdown at that path, so the live site serves it itself. The cover goes at the top, as in the preview.
  const postSlug = filePath.split("/").pop()!.replace(/\.md$/, "");
  const cover = article.images[0];
  const coverMd =
    cover?.assetId && !article.bodyMarkdown.includes(`asset:${cover.assetId}`)
      ? `![${cover.alt.replace(/[[\]\n]/g, " ")}](asset:${cover.assetId})\n\n`
      : "";
  let markdown = coverMd + article.bodyMarkdown;
  const assetIds = [...new Set([...markdown.matchAll(/\]\(asset:([a-zA-Z0-9-]+)\)/g)].map((m) => m[1]))];
  const imageFiles: { path: string; base64: string; sha?: string }[] = [];
  for (const [i, assetId] of assetIds.entries()) {
    const [asset] = await db
      .select()
      .from(schema.assets)
      .where(and(eq(schema.assets.id, assetId), eq(schema.assets.siteId, site.id)))
      .limit(1);
    if (!asset) throw new Error(`An image in this article is missing (${assetId}). Re-add it, then try again.`);
    const ext = asset.mime.includes("png") ? "png" : asset.mime.includes("webp") ? "webp" : asset.mime.includes("gif") ? "gif" : "jpg";
    const path = `public/blog/${postSlug}/image-${i + 1}.${ext}`;
    const current = await readRepoFile(installationId, repo, path, folder.branch);
    imageFiles.push({ path, base64: asset.dataBase64, sha: current?.sha });
    markdown = markdown.split(`](asset:${assetId})`).join(`](/blog/${postSlug}/image-${i + 1}.${ext})`);
  }

  const post = toMarkdown({
    slug: article.slug,
    title: article.title,
    description: article.metaDescription,
    pillar: "",
    type: "guide",
    keyword: "",
    tags: [],
    faq: [],
    author: "",
    date,
    bodyMarkdown: markdown,
  });
  return openFilePullRequest({
    installationId,
    repo,
    files: [...imageFiles, { path: filePath, base64: Buffer.from(post, "utf8").toString("base64"), sha }],
    branch: `agenticseo/${article.slug}-${Date.now().toString(36)}`,
    title: `${verb} article: ${article.title}`,
    body: `Opened by AgenticSEO from article version ${article.version}.`,
  });
}

/** Stops one queued or running agent job of this site. */
export async function stopJobAction(siteId: string, jobId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [job] = await db
    .select({ id: schema.jobs.id })
    .from(schema.jobs)
    .where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.siteId, site.id)))
    .limit(1);
  if (!job) throw new Error("Job not found");
  await stopJob(db, job.id);
  revalidatePath(`/sites/${site.id}`, "layout");
}

/**
 * Stops every agent job on a ticket. A ticket left in a working status with no job
 * (for example after a crash) goes back to To do, or to Ready when it was publishing.
 */
export async function stopTicketJobsAction(siteId: string, ticketId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const active = await db
    .select({ id: schema.jobs.id })
    .from(schema.jobs)
    .where(
      and(
        eq(schema.jobs.siteId, site.id),
        inArray(schema.jobs.status, ["queued", "running"]),
        sql`${schema.jobs.payload}->>'ticketId' = ${ticketId}`,
      ),
    );
  for (const j of active) await stopJob(db, j.id);
  if (!active.length) {
    const where = (statuses: TicketStatus[]) => and(eq(schema.tickets.id, ticketId), eq(schema.tickets.siteId, site.id), inArray(schema.tickets.status, statuses));
    await db.update(schema.tickets).set({ status: "todo", updatedAt: new Date() }).where(where(["writing", "qa", "rewrite"]));
    await db.update(schema.tickets).set({ status: "ready", updatedAt: new Date() }).where(where(["publishing"]));
  }
  revalidatePath(`/sites/${site.id}`, "layout");
}

// ---------------- Tickets ----------------

async function ownTicket(siteId: string, ticketId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [ticket] = await db
    .select()
    .from(schema.tickets)
    .where(and(eq(schema.tickets.id, ticketId), eq(schema.tickets.siteId, site.id)))
    .limit(1);
  if (!ticket) throw new Error("Ticket not found");
  return { site, ticket, db };
}

export async function createTicketAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const keyword = str(fd, "keyword");
  if (!keyword) return { message: "Enter a target keyword." };
  const type = (TICKET_TYPES as readonly string[]).includes(str(fd, "type")) ? (str(fd, "type") as TicketType) : "new_content";
  if (!isBlogTicket(type, str(fd, "targetUrl") || null)) return { message: PHASE_1_MESSAGE };
  const db = await getDb();
  const number = await nextTicketNumber(db, site.id);
  const [t] = await db
    .insert(schema.tickets)
    .values({
      siteId: site.id,
      number,
      type,
      source: "manual",
      status: "todo",
      priority: num(fd, "priority", 2),
      title: str(fd, "title") || keyword,
      keyword,
      targetUrl: str(fd, "targetUrl") || null,
      brief: str(fd, "brief"),
    })
    .returning({ id: schema.tickets.id });
  // A manual ticket without a brief gets one from the brief agent.
  if (!str(fd, "brief")) await enqueue(db, site.id, "pipeline", { ticketId: t.id, briefOnly: true });
  redirect(`/sites/${site.id}/tickets/${t.id}`);
}

export async function updateTicketAction(siteId: string, ticketId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { db, ticket } = await ownTicket(siteId, ticketId);
  await db
    .update(schema.tickets)
    .set({
      title: str(fd, "title") || ticket.title,
      keyword: str(fd, "keyword") || ticket.keyword,
      priority: num(fd, "priority", ticket.priority),
      targetUrl: str(fd, "targetUrl") || null,
      brief: String(fd.get("brief") ?? ticket.brief),
      updatedAt: new Date(),
    })
    .where(eq(schema.tickets.id, ticket.id));
  revalidatePath(`/sites/${siteId}/tickets/${ticketId}`);
  return { ok: true, message: "Saved." };
}

export async function setTicketStatusAction(siteId: string, ticketId: string, status: TicketStatus) {
  const { db, ticket } = await ownTicket(siteId, ticketId);
  if (!(TICKET_STATUSES as readonly string[]).includes(status)) throw new Error("Bad status");
  // Cancelling also stops a writer job that is still working on the article.
  if (status === "cancelled") {
    const active = await db
      .select({ id: schema.jobs.id })
      .from(schema.jobs)
      .where(and(eq(schema.jobs.siteId, ticket.siteId), inArray(schema.jobs.status, ["queued", "running"]), sql`${schema.jobs.payload}->>'ticketId' = ${ticket.id}`));
    for (const j of active) await stopJob(db, j.id);
  }
  await db
    .update(schema.tickets)
    .set({ status, updatedAt: new Date(), ...(status === "todo" ? { lastError: null } : {}) })
    .where(eq(schema.tickets.id, ticket.id));
  revalidatePath(`/sites/${siteId}`, "layout");
}

export async function runTicketAction(siteId: string, ticketId: string, kind: "pipeline") {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  if (kind === "pipeline" && ticket.status !== "todo") {
    await db.update(schema.tickets).set({ status: "todo", lastError: null }).where(eq(schema.tickets.id, ticket.id));
  }
  // Start from the current draft and its QA fixes, so the rewrite changes what QA named instead of writing a new article.
  await enqueue(db, site.id, kind, { ticketId: ticket.id, fixFromQa: true });
  revalidatePath(`/sites/${siteId}`, "layout");
}

/** Rewrites a ticket's brief with the current settings (business profile, product facts, CTAs). */
export async function refreshBriefAction(siteId: string, ticketId: string) {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  await db.update(schema.tickets).set({ brief: "", updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
  await enqueue(db, site.id, "pipeline", { ticketId: ticket.id, briefOnly: true });
  revalidatePath(`/sites/${siteId}`, "layout");
}

/** Rewrites the briefs of all tickets that are not written yet, or that QA could not pass. */
export async function refreshAllBriefsAction(siteId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const open = await db
    .select({ id: schema.tickets.id })
    .from(schema.tickets)
    .where(
      and(
        eq(schema.tickets.siteId, site.id),
        inArray(schema.tickets.status, ["todo", "backlog", "needs_human"]),
        notInArray(schema.tickets.type, ["technical"]),
      ),
    );
  for (const t of open) {
    await db.update(schema.tickets).set({ brief: "", updatedAt: new Date() }).where(eq(schema.tickets.id, t.id));
    await enqueue(db, site.id, "pipeline", { ticketId: t.id, briefOnly: true });
  }
  revalidatePath(`/sites/${site.id}`, "layout");
}

export async function markPublishedAction(siteId: string, ticketId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  const url = str(fd, "publishedUrl");
  if (!/^https?:\/\//.test(url)) return { message: "Enter the live URL." };
  await db
    .update(schema.tickets)
    .set({ status: "published", publishedUrl: url, completedAt: new Date(), updatedAt: new Date(), lastError: null })
    .where(eq(schema.tickets.id, ticket.id));
  revalidatePath(`/sites/${siteId}`, "layout");
  return { ok: true, message: "Marked as published." };
}

/**
 * Board drag from Ready to Published. Marks the ticket published at its "Page to improve" address.
 * The app does not push to a CMS, so the article must already be live there (or be put live by hand).
 */
export async function publishReadyTicketAction(siteId: string, ticketId: string): Promise<FormState> {
  const { db, ticket } = await ownTicket(siteId, ticketId);
  if (ticket.status !== "ready") return { message: "Only tickets in Ready can be published." };
  const url = ticket.targetUrl?.trim() ?? "";
  if (!/^https?:\/\//.test(url)) return { message: "This ticket has no Page to improve address. Open it and add the live URL there." };
  await db
    .update(schema.tickets)
    .set({ status: "published", publishedUrl: url, completedAt: new Date(), updatedAt: new Date(), lastError: null })
    .where(and(eq(schema.tickets.id, ticket.id), eq(schema.tickets.status, "ready")));
  revalidatePath(`/sites/${siteId}`, "layout");
  return { ok: true, message: `Marked as published at ${url}.` };
}

// ---------------- Learnings (step 8) ----------------

export async function addLearningAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const content = str(fd, "content");
  const scope = str(fd, "scope");
  if (!content) return { message: "Write the lesson first." };
  if (!["business", "writing", "research", "qa"].includes(scope)) return { message: "Pick who the lesson is for." };
  const db = await getDb();
  await db.insert(schema.learnings).values({
    siteId: site.id,
    scope: scope as "business",
    content,
    ticketId: str(fd, "ticketId") || null,
  });
  revalidatePath(`/sites/${site.id}`, "layout");
  return { ok: true, message: "Saved. The agents use this lesson from the next run." };
}

export async function toggleLearningAction(siteId: string, learningId: string, active: boolean) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db
    .update(schema.learnings)
    .set({ active })
    .where(and(eq(schema.learnings.id, learningId), eq(schema.learnings.siteId, site.id)));
  revalidatePath(`/sites/${site.id}/lessons`);
}

export async function deleteLearningAction(siteId: string, learningId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db.delete(schema.learnings).where(and(eq(schema.learnings.id, learningId), eq(schema.learnings.siteId, site.id)));
  revalidatePath(`/sites/${site.id}/lessons`);
}

// ---------------- Content review: share links and notes ----------------

export type NoteInput = { authorName?: string; quote?: string; body: string; recaptchaToken?: string };

async function latestArticle(db: Awaited<ReturnType<typeof getDb>>, ticketId: string) {
  const [a] = await db
    .select({ id: schema.articles.id, version: schema.articles.version })
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, ticketId))
    .orderBy(desc(schema.articles.version))
    .limit(1);
  return a;
}

async function insertNote(
  db: Awaited<ReturnType<typeof getDb>>,
  ticket: { id: string; siteId: string },
  input: NoteInput,
  author: { userId?: string; name: string },
): Promise<FormState> {
  const body = input.body?.trim().slice(0, 2000);
  if (!body) return { message: "Write the note first." };
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.reviewNotes)
    .where(eq(schema.reviewNotes.ticketId, ticket.id));
  if (n >= 300) return { message: "This draft has too many notes." };
  const article = await latestArticle(db, ticket.id);
  await db.insert(schema.reviewNotes).values({
    siteId: ticket.siteId,
    ticketId: ticket.id,
    articleId: article?.id ?? null,
    articleVersion: article?.version ?? null,
    userId: author.userId ?? null,
    authorName: author.name.slice(0, 80),
    quote: (input.quote ?? "").trim().slice(0, 500),
    body,
  });
  return { ok: true, message: "Note added." };
}

/** Team member adds a note on the ticket page. */
export async function addTeamNoteAction(siteId: string, ticketId: string, input: NoteInput): Promise<FormState> {
  const { db, ticket } = await ownTicket(siteId, ticketId);
  const user = await requireUser();
  const r = await insertNote(db, ticket, input, { userId: user.id, name: user.name || user.email });
  revalidatePath(`/sites/${siteId}/tickets/${ticketId}`);
  return r;
}

async function activeLink(token: string) {
  const db = await getDb();
  const [link] = await db
    .select()
    .from(schema.reviewLinks)
    .where(and(eq(schema.reviewLinks.token, token), isNull(schema.reviewLinks.revokedAt)))
    .limit(1);
  return { db, link };
}

/** A reviewer with the share link adds a note. Reviewers can never change the draft. */
export async function addPublicNoteAction(token: string, input: NoteInput): Promise<FormState> {
  const { db, link } = await activeLink(token);
  if (!link) return { message: "This review link is no longer active." };
  const name = input.authorName?.trim();
  if (!name) return { message: "Enter your name so the team knows who wrote the note." };
  const captcha = await verifyRecaptcha(input.recaptchaToken, "review_note");
  if (captcha) return { message: captcha };
  const r = await insertNote(db, { id: link.ticketId, siteId: link.siteId }, input, { name: `${name} (reviewer)` });
  revalidatePath(`/review/${token}`);
  return r;
}

export async function createReviewLinkAction(siteId: string, ticketId: string) {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  const user = await requireUser();
  const [existing] = await db
    .select({ id: schema.reviewLinks.id })
    .from(schema.reviewLinks)
    .where(and(eq(schema.reviewLinks.ticketId, ticket.id), isNull(schema.reviewLinks.revokedAt)))
    .limit(1);
  if (!existing) await db.insert(schema.reviewLinks).values({ siteId: site.id, ticketId: ticket.id, token: randomToken(18), createdBy: user.id });
  revalidatePath(`/sites/${siteId}/tickets/${ticketId}`);
}

export async function revokeReviewLinkAction(siteId: string, ticketId: string) {
  const { db, ticket } = await ownTicket(siteId, ticketId);
  await db
    .update(schema.reviewLinks)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.reviewLinks.ticketId, ticket.id), isNull(schema.reviewLinks.revokedAt)));
  revalidatePath(`/sites/${siteId}/tickets/${ticketId}`);
}

export async function setNoteStatusAction(siteId: string, noteId: string, status: "open" | "resolved") {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db
    .update(schema.reviewNotes)
    .set({ status })
    .where(and(eq(schema.reviewNotes.id, noteId), eq(schema.reviewNotes.siteId, site.id)));
  revalidatePath(`/sites/${siteId}`, "layout");
}

/** Turns a note into a lesson so the agents learn it for every future article. */
export async function noteToLessonAction(siteId: string, noteId: string, scope: "writing" | "business" | "qa" | "research") {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [note] = await db
    .select()
    .from(schema.reviewNotes)
    .where(and(eq(schema.reviewNotes.id, noteId), eq(schema.reviewNotes.siteId, site.id)))
    .limit(1);
  if (!note) return;
  await db.insert(schema.learnings).values({
    siteId: site.id,
    ticketId: note.ticketId,
    scope,
    content: note.quote ? `${note.body} (Example: "${note.quote.slice(0, 200)}")` : note.body,
  });
  revalidatePath(`/sites/${siteId}`, "layout");
}

/** AI summary of all open notes: one action list for the team. */
export async function summarizeNotesAction(siteId: string, ticketId: string): Promise<FormState> {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  const notes = await db
    .select()
    .from(schema.reviewNotes)
    .where(and(eq(schema.reviewNotes.ticketId, ticket.id), eq(schema.reviewNotes.status, "open")))
    .orderBy(schema.reviewNotes.createdAt);
  if (!notes.length) return { message: "There are no open notes to summarize." };
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.llmApiKey) return { message: AI_UNAVAILABLE };
  try {
    const text = await createLlm(withDefaults(site.config), secrets, "qa", (u) =>
      recordAiUsage(db, { siteId: site.id, ticketId: ticket.id }, "notes_summary", u),
    ).text({
      system:
        "You summarize review notes on a blog draft for a content team. Plain, short English. Group notes that ask for the same thing. Point out notes that disagree with each other. End with which notes look like general lessons for future articles.",
      prompt: `Draft: "${ticket.title}"\n\nNotes:\n${notes
        .map((n, i) => `${i + 1}. ${n.authorName}${n.quote ? ` on "${n.quote}"` : ""}: ${n.body}`)
        .join("\n")}\n\nWrite a numbered list of changes to make, then "Conflicts:" and "Possible lessons:" (or "none").`,
      maxTokens: 8000,
      effort: "low",
    });
    return { ok: true, message: text.trim() };
  } catch (e) {
    return { message: (e as Error).message };
  }
}

/** The writer revises the draft with all open notes, then QA checks it again. */
export async function reviseWithNotesAction(siteId: string, ticketId: string) {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  await db.update(schema.tickets).set({ status: "todo", lastError: null }).where(eq(schema.tickets.id, ticket.id));
  await enqueue(db, site.id, "pipeline", { ticketId: ticket.id, reviseWithNotes: true });
  revalidatePath(`/sites/${siteId}`, "layout");
}

export async function deleteNoteAction(siteId: string, noteId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db.delete(schema.reviewNotes).where(and(eq(schema.reviewNotes.id, noteId), eq(schema.reviewNotes.siteId, site.id)));
  revalidatePath(`/sites/${siteId}`, "layout");
}

// ---------------- AI assistant prompts ----------------

export async function addPromptAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const prompt = str(fd, "prompt");
  if (prompt.length < 8) return { message: "Write the prompt the way people type it into ChatGPT or Gemini." };
  const db = await getDb();
  await db.insert(schema.aiPrompts).values({ siteId: site.id, prompt, keyword: str(fd, "keyword").toLowerCase(), source: "manual" });
  revalidatePath(`/sites/${site.id}/insights`);
  return { ok: true, message: "Prompt added. It is mapped and checked in the next AI prompts run." };
}

export async function retirePromptAction(siteId: string, promptId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db
    .update(schema.aiPrompts)
    .set({ active: false, updatedAt: new Date() })
    .where(and(eq(schema.aiPrompts.id, promptId), eq(schema.aiPrompts.siteId, site.id)));
  revalidatePath(`/sites/${site.id}/insights`);
}

async function ownPrompt(siteId: string, promptId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [prompt] = await db
    .select()
    .from(schema.aiPrompts)
    .where(and(eq(schema.aiPrompts.id, promptId), eq(schema.aiPrompts.siteId, site.id)))
    .limit(1);
  if (!prompt) throw new Error("Prompt not found");
  return { site, db, prompt };
}

/** Creates (or links) a ticket so the content gap for this prompt gets written. */
export async function promptTicketAction(siteId: string, promptId: string) {
  const { site, db, prompt } = await ownPrompt(siteId, promptId);
  const ctx = buildContext(db, site, () => {});
  await ticketForPrompt(ctx, prompt.action ? prompt : { ...prompt, action: "new" }, prompt.matchReason || "Created from the AI prompts list.");
  revalidatePath(`/sites/${site.id}`, "layout");
}

/** Asks ChatGPT and Gemini this one prompt now. */
export async function checkPromptNowAction(siteId: string, promptId: string): Promise<FormState> {
  const { site, db, prompt } = await ownPrompt(siteId, promptId);
  const ctx = buildContext(db, site, () => {}, { jobType: "prompts" });
  const keys = engineKeys(ctx);
  const { plan, limits } = await siteLimits(db, site.id);
  const engines = (["chatgpt", "gemini"] as const).filter((e) => ctx.config.aiVisibility.engines[e] && keys[e] && PLAN_ENGINES[plan].includes(e));
  if (!engines.length) return { message: AI_UNAVAILABLE };
  if (!(await spendSiteCredits(db, site.id, CREDIT_COST.promptCheck, `Prompt check: ${prompt.prompt}`.slice(0, 120)))) {
    return { message: await explainShortfall(db, site.id, CREDIT_COST.promptCheck) };
  }
  const runs = Math.min(runsPerPrompt(ctx), limits.runsPerPrompt);
  const rounds = await Promise.all(engines.map((e) => checkPromptRound(ctx, prompt, e, engineRuns(e, runs))));
  if (rounds.every((r) => !r)) await refundSiteCredits(db, site.id, CREDIT_COST.promptCheck, "Prompt check failed");
  await db.update(schema.aiPrompts).set({ lastCheckedAt: new Date() }).where(eq(schema.aiPrompts.id, prompt.id));
  revalidatePath(`/sites/${site.id}/insights`);
  return {
    ok: true,
    message: engines
      .map((e, i) => {
        const r = rounds[i];
        const label = e === "chatgpt" ? "ChatGPT" : "Gemini";
        return r ? `${label}: names you in ${r.visible} of ${r.runs} runs (${Math.round(r.rate * 100)}%)${r.cited ? `, cites you in ${r.cited}` : ""}` : `${label}: failed`;
      })
      .join(" · "),
  };
}

// ---------------- Image library (approved product screenshots) ----------------

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export async function uploadLibraryImagesAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const description = str(fd, "description");
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { message: "Choose one or more images." };
  if (description.length < 10) return { message: "Describe what the image shows (the writer uses this to pick it), for example: Playground with a revenue chart and a follow-up question." };
  const db = await getDb();
  let saved = 0;
  for (const f of files.slice(0, 5)) {
    if (!IMAGE_TYPES.includes(f.type)) return { message: `${f.name}: use PNG, JPG, WebP or GIF.` };
    if (f.size > 5 * 1024 * 1024) return { message: `${f.name} is larger than 5 MB.` };
    await db.insert(schema.assets).values({
      siteId: site.id,
      mime: f.type,
      dataBase64: Buffer.from(await f.arrayBuffer()).toString("base64"),
      alt: description.slice(0, 200),
      description,
      library: true,
      sourceUrl: `upload:${f.name}`,
    });
    saved++;
  }
  revalidatePath(`/sites/${site.id}/images`);
  return { ok: true, message: `${saved} image(s) added. Writers use them from the next article.` };
}

export async function updateLibraryImageAction(siteId: string, assetId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const description = str(fd, "description");
  if (description.length < 10) return { message: "Describe what the image shows." };
  const db = await getDb();
  await db
    .update(schema.assets)
    .set({ description, alt: description.slice(0, 200) })
    .where(and(eq(schema.assets.id, assetId), eq(schema.assets.siteId, site.id)));
  revalidatePath(`/sites/${site.id}/images`);
  return { ok: true, message: "Saved." };
}

/** Makes blog covers (logo, site name, title on a light card) for each title, one per line, and adds them to the library. */
export async function createBlogCoversAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const titles = str(fd, "titles")
    .split("\n")
    .map((t) => t.trim())
    .filter((t) => t.length >= 8)
    .slice(0, 40);
  if (!titles.length) return { message: "Type one article title per line (at least 8 characters each)." };
  const category = str(fd, "category");
  for (const title of titles) await ensureBlogCover(site.id, site.name, site.siteUrl, title, category || undefined);
  revalidatePath(`/sites/${site.id}/images`);
  return { ok: true, message: `${titles.length} cover(s) in the image library. Articles on these titles use them as the top image.` };
}

/** Adds a set of call-to-action banners (three colour styles) to the library. */
export async function createCtaImagesAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const headline = str(fd, "headline");
  const button = str(fd, "button") || "Start free";
  if (headline.length < 8) return { message: "Write the call-to-action headline (at least 8 characters)." };
  for (const style of ["indigo", "dark", "light"] as const) await saveCtaImage(site.id, site.name, site.siteUrl, headline, button, style);
  revalidatePath(`/sites/${site.id}/images`);
  return { ok: true, message: "3 call-to-action images added to the library." };
}

/** Puts a library image on top of an article, so it is the cover shown and published. */
export async function setArticleCoverAction(siteId: string, articleId: string, assetId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const [asset] = await db
    .select({ id: schema.assets.id, alt: schema.assets.alt })
    .from(schema.assets)
    .where(and(eq(schema.assets.id, assetId), eq(schema.assets.siteId, site.id), eq(schema.assets.library, true)))
    .limit(1);
  const [article] = await db
    .select({ images: schema.articles.images })
    .from(schema.articles)
    .where(and(eq(schema.articles.id, articleId), eq(schema.articles.siteId, site.id)))
    .limit(1);
  if (!asset || !article) return;
  const rest = article.images.filter((i) => i.assetId !== asset.id);
  const cover = { assetId: asset.id, sourceUrl: "library", alt: asset.alt };
  await db
    .update(schema.articles)
    .set({ images: [cover, ...rest] })
    .where(eq(schema.articles.id, articleId));
  revalidatePath(`/sites/${site.id}/tickets`);
}

/** Takes an image out of the library. The file stays, so published articles that use it keep working. */
export async function removeLibraryImageAction(siteId: string, assetId: string) {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  await db
    .update(schema.assets)
    .set({ library: false })
    .where(and(eq(schema.assets.id, assetId), eq(schema.assets.siteId, site.id)));
  revalidatePath(`/sites/${site.id}/images`);
}

// ---------------- Fact check: approved facts vs the live website ----------------

/**
 * Compares the approved product facts with the live pricing and documentation pages, lists the conflicts,
 * then updates the approved facts in the Business profile: keeps what the website supports, replaces what it contradicts,
 * and adds the facts the website states that were missing.
 */
export async function checkFactsAction(siteId: string): Promise<FormState> {
  const { site } = await requireSite(siteId);
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.llmApiKey) return { message: AI_UNAVAILABLE };
  if (!config.business.productFacts.trim()) return { message: "Add approved product facts first (or use Generate from my website)." };
  const db = await getDb();
  const ctx = buildContext(db, site, () => {});
  const pages = await livePages(ctx);
  const scan = await scanSite(site.siteUrl).catch(() => null);
  const all = [...pages, ...(scan?.pages ?? []).map((p) => ({ url: p.url, text: p.text.slice(0, 5000) }))];
  if (!all.length) return { message: "Could not read your website. Add your pricing page under Documentation pages." };
  const llm = createLlm(config, secrets, "qa", (u) => recordAiUsage(db, { siteId: site.id }, "fact_check", u));
  const livePagesText = all.map((p) => `# Live page: ${p.url}\n${p.text}`).join("\n\n");
  const before = config.business.productFacts;
  try {
    const report = await llm.text({
      system:
        "You compare a company's approved product facts with its live website. Report only real conflicts and important missing facts. Plain, short English. Plain text only: no markdown, no asterisks, no bold. Start each list item with a dash.",
      prompt: `# Approved product facts\n${before}\n\n${livePagesText}\n\nList: 1) facts that conflict with the website (quote both, say which page), 2) facts on the website that are missing from the approved list (prices, limits, trial length, account rules), 3) facts you could not confirm. If everything matches, say "All approved facts match the website."`,
      maxTokens: 8000,
      effort: "low",
    });
    const text = report.trim().replace(/\*\*/g, "");

    // Update the approved facts from the same pages (the same refresh the writer runs before every article).
    const refreshed = await refreshApprovedFacts(ctx, { force: true, llm });
    if (refreshed.status === "updated") revalidatePath(`/sites/${site.id}`, "layout");
    const updateNote = refreshed.note;
    return { ok: true, message: `${text}\n\n${updateNote}\n(Checked ${all.length} page(s).)` };
  } catch (e) {
    return { message: (e as Error).message };
  }
}

/**
 * Proposes new approved product facts from the live website: keeps facts that are still true, replaces outdated ones.
 * Nothing is saved. The user reads the proposal and confirms it with saveApprovedFactsAction.
 */
export async function proposeFactsAction(siteId: string): Promise<{ ok: boolean; facts?: string; message?: string }> {
  const { site } = await requireSite(siteId);
  const config = withDefaults(site.config);
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.llmApiKey) return { ok: false, message: AI_UNAVAILABLE };
  const db = await getDb();
  const ctx = buildContext(db, site, () => {});
  const pages = await livePages(ctx);
  const scan = await scanSite(site.siteUrl).catch(() => null);
  const all = [...pages, ...(scan?.pages ?? []).map((p) => ({ url: p.url, text: p.text.slice(0, 5000) }))];
  if (!all.length) return { ok: false, message: "Could not read your website. Add your pricing page under Documentation pages." };
  try {
    const out = await createLlm(config, secrets, "qa", (u) => recordAiUsage(db, { siteId: site.id }, "fact_check", u)).text({
      system:
        "You update a company's approved product facts so they match its live website. Use only what the live pages say. Never invent a price, limit, date or feature. Plain, short English.",
      prompt: `# Current approved product facts\n${config.business.productFacts || "(none)"}\n\n${all.map((p) => `# Live page: ${p.url}\n${p.text}`).join("\n\n")}\n\nWrite the updated approved facts, one fact per line, no bullets, no headings, no commentary. Keep every current fact that the website still supports. Replace or remove any fact that the website contradicts (for example old plans, prices or limits). Add the pricing, plan, limit and trial facts the website states. Return only the facts.`,
      maxTokens: 8000,
      effort: "low",
    });
    const facts = out.trim().replace(/^[-*]\s+/gm, "");
    if (!facts) return { ok: false, message: "The AI returned no facts. Try again." };
    return { ok: true, facts };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Saves the approved product facts the user confirmed, then checks the current draft again. */
export async function saveApprovedFactsAction(siteId: string, ticketId: string, facts: string): Promise<FormState> {
  const { raw: site } = await requireSite(siteId);
  const text = facts.replace(/\r\n/g, "\n").trim();
  if (!text) return { message: "The approved facts cannot be empty." };
  const config = withDefaults(site.config);
  config.business.productFacts = text.slice(0, 20000);
  const db = await getDb();
  await db.update(schema.sites).set({ config }).where(eq(schema.sites.id, site.id));
  const { ticket } = await ownTicket(siteId, ticketId);
  // Briefs written before this change carry the old prices and limits, and the writer treats the brief as its contract.
  // So this ticket gets a new brief and a new draft, and the other open tickets get a new brief before they are written.
  await db.update(schema.tickets).set({ brief: "", updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
  await enqueue(db, site.id, "pipeline", { ticketId: ticket.id });
  const others = await db
    .select({ id: schema.tickets.id })
    .from(schema.tickets)
    .where(and(eq(schema.tickets.siteId, site.id), ne(schema.tickets.id, ticket.id), inArray(schema.tickets.status, ["todo", "backlog", "needs_human"]), notInArray(schema.tickets.type, ["technical"])));
  for (const t of others) {
    await db.update(schema.tickets).set({ brief: "", updatedAt: new Date() }).where(eq(schema.tickets.id, t.id));
    await enqueue(db, site.id, "pipeline", { ticketId: t.id, briefOnly: true });
  }
  revalidatePath(`/sites/${site.id}`, "layout");
  return { ok: true, message: `Saved. The brief is rewritten with the new facts and the writer starts a new draft (an older version stays as it is).${others.length ? ` ${others.length} other open article${others.length === 1 ? "" : "s"} get a new brief too.` : ""}` };
}

/** Runs QA again on the current draft, with the current rules and facts. */
export async function rerunQaAction(siteId: string, ticketId: string) {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  if (!ticket.currentArticleId) throw new Error("There is no draft yet.");
  await enqueue(db, site.id, "pipeline", { ticketId: ticket.id, qaOnly: true });
  revalidatePath(`/sites/${siteId}`, "layout");
}

/**
 * Saves the editor's changes as a new draft version, then runs QA on it.
 * Only the latest version can be edited, so the writer and the reviewers always work on the same text.
 */
export async function saveDraftAction(siteId: string, ticketId: string, articleId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { db, ticket, site } = await ownTicket(siteId, ticketId);
  if (ticket.currentArticleId !== articleId) return { message: "Open the latest version to edit it." };
  const [current] = await db.select().from(schema.articles).where(eq(schema.articles.id, articleId)).limit(1);
  if (!current) return { message: "Draft not found." };

  const title = str(fd, "title").slice(0, 200);
  const metaTitle = str(fd, "metaTitle").slice(0, 200);
  const metaDescription = str(fd, "metaDescription").slice(0, 400);
  const excerpt = str(fd, "excerpt").slice(0, 400);
  const faq = parseFaqText(String(fd.get("faq") ?? ""));
  const body = String(fd.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!title) return { message: "The title cannot be empty." };
  if (body.length < 50) return { message: "The draft is too short to save. Add the text, then save again." };
  if (
    title === current.title &&
    metaTitle === current.metaTitle &&
    metaDescription === current.metaDescription &&
    excerpt === current.excerpt &&
    JSON.stringify(faq) === JSON.stringify(current.faq) &&
    body === current.bodyMarkdown.trim()
  ) {
    return { message: "Nothing changed." };
  }

  const [last] = await db
    .select({ v: schema.articles.version })
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, ticket.id))
    .orderBy(desc(schema.articles.version))
    .limit(1);
  // Earlier notes stay. A changed title or meta title is recorded as a risk note, because the slug (and any ranking) stays.
  const kept = (current.notes ?? "").replace(/Edited in the app\.?\s*/g, "").trim();
  const [first] = await db
    .select({ title: schema.articles.title, metaTitle: schema.articles.metaTitle })
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, ticket.id))
    .orderBy(asc(schema.articles.version))
    .limit(1);
  const base = first ?? current;
  const titleChanged = title !== base.title || metaTitle !== base.metaTitle;
  const riskNote = titleChanged && !kept.includes("Title changed on an existing URL")
    ? `Title changed on an existing URL that may already rank. Old title: "${base.title}". New title: "${title}". Slug unchanged. Rankings may move for a few weeks after publishing; check Search Console before publishing.`
    : "";
  const editNotes = [kept, riskNote].filter(Boolean).join("\n");
  const [next] = await db
    .insert(schema.articles)
    .values({
      siteId: site.id,
      ticketId: ticket.id,
      version: (last?.v ?? 0) + 1,
      title,
      slug: current.slug,
      metaTitle,
      metaDescription,
      excerpt,
      bodyMarkdown: body,
      faq,
      schemaJsonLd: withFaqSchema(current.schemaJsonLd, faq),
      images: current.images,
      notes: editNotes,
    })
    .returning();
  await db.update(schema.tickets).set({ currentArticleId: next.id, updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
  await enqueue(db, site.id, "pipeline", { ticketId: ticket.id, qaOnly: true });
  revalidatePath(`/sites/${siteId}/tickets/${ticketId}`);
  return { ok: true, message: `Saved as v${next.version}. QA is checking it now.` };
}

/**
 * Sets the repo file that holds a page's copy (the mapping in section 3.6 of the scope doc). An empty path clears it.
 * Only a page address can be mapped, and only to a Markdown file inside a page content folder.
 */
export async function saveGithubPageFileAction(siteId: string, targetUrl: string, filePath: string): Promise<void> {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const path = filePath.trim();
  if (!isPageUrl(targetUrl)) throw new Error("Only a page address (not a /blog/ post) can be mapped to a repo file.");
  if (path && !isSafePageFilePath(path)) {
    throw new Error("The file must be a .md file inside content/pages/ or src/content/pages/, for example content/pages/pricing.md.");
  }
  const config = withDefaults(site.config);
  const githubPageFiles = withPageFile(config.githubPageFiles, targetUrl, path);
  await db.update(schema.sites).set({ config: { ...config, githubPageFiles } }).where(eq(schema.sites.id, site.id));
  revalidatePath(`/sites/${siteId}/tickets`, "page");
}

/**
 * The images a page copy uses, ready to commit: each `](asset:<id>)` link becomes `](/pages/<slug>/image-N.ext)`, and
 * the image bytes go to public/pages/<slug>/ in the repo. Throws if an image is missing from the library.
 */
async function collectPageImages(
  db: Awaited<ReturnType<typeof getDb>>,
  siteId: string,
  bodyMarkdown: string,
  slug: string,
): Promise<{ body: string; images: { path: string; base64: string }[] }> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`The article slug "${slug}" cannot be used as a folder name.`);
  const assetIds = [...new Set([...bodyMarkdown.matchAll(/\]\(asset:([a-zA-Z0-9-]+)\)/g)].map((m) => m[1]))];
  let body = bodyMarkdown;
  const images: { path: string; base64: string }[] = [];
  for (const [i, assetId] of assetIds.entries()) {
    const [asset] = await db
      .select()
      .from(schema.assets)
      .where(and(eq(schema.assets.id, assetId), eq(schema.assets.siteId, siteId)))
      .limit(1);
    if (!asset) throw new Error(`An image in this page (${assetId}) is missing from the library. Re-add it, then try again.`);
    const ext = asset.mime.includes("png") ? "png" : asset.mime.includes("webp") ? "webp" : asset.mime.includes("gif") ? "gif" : "jpg";
    const name = `image-${i + 1}.${ext}`;
    images.push({ path: `public/pages/${slug}/${name}`, base64: asset.dataBase64 });
    body = body.split(`](asset:${assetId})`).join(`](/pages/${slug}/${name})`);
  }
  return { body, images };
}

/**
 * Opens a pull request that replaces a page's content file with this page's copy. The file comes from the mapping set
 * on the ticket. Nothing changes on the default branch until the pull request is merged.
 */
export async function createPagePullRequestAction(siteId: string, articleId: string): Promise<string> {
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const secrets = decryptSecrets(site.secrets);
  if (!secrets.githubApp) throw new Error("Connect GitHub first (Settings > Integrations).");
  const repos = await githubInstallationRepos(secrets.githubApp.installationId);
  if (repos.names.length !== 1) {
    throw new Error("Pick exactly one repository on GitHub (Settings > Integrations) so AgenticSEO knows where to open the pull request.");
  }
  const [article] = await db
    .select()
    .from(schema.articles)
    .where(and(eq(schema.articles.id, articleId), eq(schema.articles.siteId, site.id)))
    .limit(1);
  if (!article) throw new Error("Article not found");
  const [ticket] = await db
    .select({ id: schema.tickets.id, targetUrl: schema.tickets.targetUrl, githubPr: schema.tickets.githubPr })
    .from(schema.tickets)
    .where(eq(schema.tickets.id, article.ticketId))
    .limit(1);
  if (!ticket?.targetUrl || !isPageUrl(ticket.targetUrl)) {
    throw new Error("This ticket is not a page. Use Send to GitHub for blog articles.");
  }
  const filePath = pageFileFor(withDefaults(site.config).githubPageFiles, ticket.targetUrl);
  if (!filePath) throw new Error("Set the repo file for this page first (on this ticket, under Repo file).");
  if (!isSafePageFilePath(filePath)) throw new Error(`The repo file ${filePath} is not a .md file inside content/pages/. Fix it on this ticket.`);
  // Images live in AgenticSEO's database. They are copied into the repo under public/pages/<slug>/, and the page copy
  // links to those paths, so the customer's site serves them on its normal deploy.
  const pageImages = await collectPageImages(db, site.id, article.bodyMarkdown, article.slug);

  const installationId = secrets.githubApp.installationId;
  const repo = repos.names[0];
  const content = pageContentMarkdown({
    title: article.title,
    metaTitle: article.metaTitle,
    metaDescription: article.metaDescription,
    bodyMarkdown: pageImages.body,
  });
  const base64 = Buffer.from(content, "utf8").toString("base64");

  // A pull request already open for this ticket: add a commit to its branch instead of opening a second one.
  const open = ticket.githubPr;
  if (open && open.repo === repo && open.state === "open") {
    const live = await pullRequestStatus(installationId, repo, open.number);
    if (live === "open") {
      await commitFilesToBranch({
        installationId,
        repo,
        branch: open.branch,
        files: [
          ...pageImages.images.map((img) => ({ path: img.path, base64: img.base64, message: `Add image for page copy: ${img.path}` })),
          { path: filePath, base64, message: `Update page copy: ${article.title} (article version ${article.version})` },
        ],
      });
      await db
        .update(schema.tickets)
        .set({ githubPr: { ...open, checkedAt: new Date().toISOString() }, updatedAt: new Date() })
        .where(eq(schema.tickets.id, ticket.id));
      revalidatePath(`/sites/${siteId}/tickets/${ticket.id}`);
      return open.url;
    }
    // Merged or closed on GitHub since the last check: record it, then open a new pull request below.
    await db
      .update(schema.tickets)
      .set({ githubPr: { ...open, state: live, checkedAt: new Date().toISOString() } })
      .where(eq(schema.tickets.id, ticket.id));
  }

  const { branch } = await findPostFolder(installationId, repo);
  const current = await readRepoFile(installationId, repo, filePath, branch);
  const images = await Promise.all(
    pageImages.images.map(async (img) => ({ ...img, sha: (await readRepoFile(installationId, repo, img.path, branch))?.sha })),
  );
  const newBranch = `agenticseo/page-${article.slug}-${Date.now().toString(36)}`;
  const url = await openFilePullRequest({
    installationId,
    repo,
    files: [...images, { path: filePath, base64, sha: current?.sha }],
    branch: newBranch,
    title: `${current ? "Update" : "Add"} page copy: ${article.title}`,
    body: `Opened by AgenticSEO from article version ${article.version} for ${ticket.targetUrl}. File: ${filePath}.`,
  });
  const number = pullRequestNumber(url);
  if (number) {
    await db
      .update(schema.tickets)
      .set({
        githubPr: { repo, number, url, branch: newBranch, state: "open", checkedAt: new Date().toISOString() },
        updatedAt: new Date(),
      })
      .where(eq(schema.tickets.id, ticket.id));
  }
  revalidatePath(`/sites/${siteId}/tickets/${ticket.id}`);
  return url;
}
