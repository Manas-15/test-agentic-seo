// Shared types and defaults for per-site configuration. Safe to import from client code.
import { EMPTY_PLATFORM, type PlatformInfo } from "./platform";
import { DEFAULT_MARKDOWN_FORMAT, type MarkdownFormatInfo } from "./markdown-format";

export type LlmProvider = "anthropic" | "openai" | "gemini" | "openai_compatible";

export type ScreenshotProvider = "builtin" | "screenshotone" | "microlink" | "none";
export const SCREENSHOT_PROVIDERS: { id: ScreenshotProvider; label: string; description: string }[] = [
  { id: "builtin", label: "Built-in (free)", description: "Chromium with Playwright on this server. No key, no monthly limit. Hides most cookie banners and chat widgets." },
  { id: "microlink", label: "Microlink", description: "Free for about 50 screenshots a day with no key. Add an API key for more." },
  { id: "screenshotone", label: "ScreenshotOne", description: "Paid service (100 free a month). Strong blocking of ads and cookie banners." },
  { id: "none", label: "No screenshots", description: "Articles get no images. QA does not require images." },
];

export type SerpProvider = "auto" | "serpapi" | "serper" | "brave" | "dataforseo" | "none";
export const SERP_PROVIDERS: { id: SerpProvider; label: string; description: string; keyName?: keyof SiteSecrets; keyLabel?: string }[] = [
  { id: "auto", label: "Automatic", description: "Uses the first service below that has a key. Without any key, briefs work from the AI's own knowledge." },
  { id: "serpapi", label: "SerpApi", description: "Google results. Free plan: about 250 searches a month.", keyName: "serpapiKey", keyLabel: "SerpApi API key" },
  { id: "serper", label: "Serper.dev", description: "Google results. 2,500 free searches once, then paid.", keyName: "serperKey", keyLabel: "Serper API key" },
  { id: "brave", label: "Brave Search", description: "Brave's own index (not Google). About $5 free credit a month.", keyName: "braveKey", keyLabel: "Brave Search API key" },
  { id: "dataforseo", label: "DataForSEO", description: "Google results. Paid. Uses the DataForSEO login below." },
  { id: "none", label: "None", description: "No live results. Briefs say the SERP is inferred." },
];

export type AnalyticsProvider = "posthog" | "ga4" | "none";

/** Agent jobs that can use their own (for example cheaper) model. Empty = the main model. */
export type LlmTask = "research" | "brief" | "writer" | "qa" | "mapping";
export const LLM_TASKS: { id: LlmTask; label: string; help: string }[] = [
  { id: "research", label: "Keyword research and audits", help: "Reads a lot of data. A strong model helps." },
  { id: "brief", label: "Content briefs", help: "A mid-size model is usually enough." },
  { id: "writer", label: "Writer", help: "Writes the articles. Haiku 5.5 is the default for speed and cost. Use a stronger model for hard topics." },
  { id: "qa", label: "QA review", help: "Checks facts and voice. Haiku 5.5 is the default." },
  { id: "mapping", label: "Prompt mapping", help: "Matches AI prompts to pages. Short, structured answers. Haiku 5.5 is the default." },
];

/** Cheap defaults for Anthropic sites. Set a task to the main model name to use a stronger model for it. */
export const DEFAULT_TASK_MODELS: Partial<Record<LlmTask, string>> = {
  writer: "claude-haiku-5-5",
  qa: "claude-haiku-5-5",
  mapping: "claude-haiku-5-5",
};

export type SiteConfig = {
  business: {
    description: string;
    audience: string;
    products: string;
    productFacts: string;
    prohibitedClaims: string;
    voice: string;
    bannedPhrases: string;
    competitors: string;
    seedTopics: string;
    avoidTopics: string;
    /** The site's own writing guide (a skill.md text). The writer follows it, below the brief and the approved facts. */
    writingSkill: string;
    /** Official pages (pricing, privacy, security, help) that back product, privacy and data claims. One URL per line. */
    docPages: string;
    /** When the approved facts were last read from the website and updated (ISO time). Set by the automatic refresh. */
    factsRefreshedAt?: string;
  };
  ctas: { label: string; url: string }[];
  conversionUrls: string[];
  market: { locationName: string; languageCode: string };
  llm: { provider: LlmProvider; model: string; baseUrl: string; taskModels: Partial<Record<LlmTask, string>> };
  /** clientEmail is the service account email, kept so the UI can show which account to add in Search Console. */
  gsc: { property: string; clientEmail: string };
  posthog: { host: string; projectId: string; conversionEvent: string };
  /** Non-secret CMS fields; secret CMS fields live in SiteSecrets.cms. */
  cms: Record<string, string>;
  /** The website platform: detected when the site is read, or chosen by the user. */
  platform: PlatformInfo;
  /** The layout of the article .md download, so the website's importer accepts it. */
  markdownFormat: MarkdownFormatInfo;
  /** Page address (path, e.g. "/pricing") to the repo file that holds its copy, e.g. "content/pages/pricing.md". */
  githubPageFiles?: Record<string, string>;
  screenshots: { provider: ScreenshotProvider };
  /** Keyword idea sources for research. Search Console is always used when connected. */
  keywords: { autocomplete: boolean; bing: boolean; dataforseo: boolean };
  serp: { provider: SerpProvider };
  analytics: { provider: AnalyticsProvider; ga4PropertyId: string; ga4ConversionEvent: string };
  /** AI assistant prompts: which prompts people use to find products like this, and whether ChatGPT/Gemini name the site. */
  aiVisibility: {
    enabled: boolean;
    promptCount: number;
    /** Times each prompt is asked per engine in one check. AI answers change per run, so one run is noise. */
    runsPerPrompt: number;
    engines: { chatgpt: boolean; gemini: boolean };
    chatgptModel: string;
    geminiModel: string;
    /** New or update tickets the weekly run may create from prompt gaps. */
    maxTicketsPerRun: number;
  };
  /** Content calendar: days without content, as YYYY-MM-DD, on top of weekends. */
  calendar: { holidays: string[] };
  schedule: {
    enabled: boolean;
    researchDay: number; // 0 = Sunday
    auditDay: number;
    hourUtc: number;
    /** Minute of the hour (0-59), in UTC. Stored separately so 04:30 UTC is possible. */
    minuteUtc: number;
    ticketsPerResearch: number;
    auditTicketsMax: number;
    writerAutoPickup: boolean;
    articlesPerWeek: number;
    /** Stop AI calls for the month when this much is spent (USD). 0 = no limit. */
  };
  qa: {
    maxReadingGrade: number;
    minScore: number;
    maxRewrites: number;
    banEmDash: boolean;
    minWords: number;
    minImages: number;
  };
};

export type SiteSecrets = {
  llmApiKey?: string;
  dataforseoLogin?: string;
  dataforseoPassword?: string;
  gscServiceAccountJson?: string;
  /** "Connect with Google": the refresh token and the Google account email it belongs to. */
  googleOAuth?: { refreshToken: string; email: string };
  /** "Connect with GitHub": the GitHub App installation on the owner's account or organisation. */
  githubApp?: { installationId: string; login: string; accountType: string };
  screenshotoneAccessKey?: string;
  microlinkApiKey?: string;
  serpapiKey?: string;
  serperKey?: string;
  braveKey?: string;
  bingApiKey?: string;
  /** The tenant's own X developer app (X bills this app) and the connected account's tokens. */
  /** Keys for AI assistant checks. Fall back to the main AI key when the main provider is the same. */
  openaiKey?: string;
  geminiKey?: string;
  posthogApiKey?: string;
  cms?: Record<string, string>;
};

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-6.2-sol",
  gemini: "gemini-2.5-pro",
  openai_compatible: "",
};

export const MODEL_SUGGESTIONS: Record<LlmProvider, string[]> = {
  anthropic: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-1"],
  openai: ["gpt-6.2-sol"],
  gemini: ["gemini-2.5-pro", "gemini-2.5-flash"],
  openai_compatible: [],
};

/** Longest writing skill stored. Longer text is cut, so one skill cannot crowd out the rest of the writer prompt. */
export const WRITING_SKILL_MAX_CHARS = 20000;

export function defaultSiteConfig(): SiteConfig {
  return {
    business: {
      description: "",
      audience: "",
      products: "",
      productFacts: "",
      prohibitedClaims: "",
      voice: "Friendly, plain, direct. Short sentences. Talk to one reader.",
      bannedPhrases:
        "delve, unlock, harness, game-changer, game-changing, seamless, robust, cutting-edge, in today's fast-paced world, let's dive in, ever-evolving, it is important to note, whether you're a",
      competitors: "",
      seedTopics: "",
      avoidTopics: "",
      writingSkill: "",
      docPages: "",
    },
    ctas: [],
    conversionUrls: [],
    market: { locationName: "United States", languageCode: "en" },
    llm: { provider: "anthropic", model: DEFAULT_MODELS.anthropic, baseUrl: "", taskModels: { ...DEFAULT_TASK_MODELS } },
    gsc: { property: "", clientEmail: "" },
    posthog: { host: "https://us.posthog.com", projectId: "", conversionEvent: "" },
    cms: {},
    platform: { ...EMPTY_PLATFORM },
    markdownFormat: { ...DEFAULT_MARKDOWN_FORMAT },
    // Off by default. It can only be switched on once a website is connected (see the settings page).
    screenshots: { provider: "builtin" },
    keywords: { autocomplete: true, bing: false, dataforseo: true },
    serp: { provider: "auto" },
    analytics: { provider: "posthog", ga4PropertyId: "", ga4ConversionEvent: "" },
    aiVisibility: {
      enabled: true,
      promptCount: 5,
      runsPerPrompt: 3,
      engines: { chatgpt: false, gemini: true },
      chatgptModel: "gpt-6.2-sol",
      geminiModel: "gemini-2.5-flash-lite",
      maxTicketsPerRun: 3,
    },
    calendar: { holidays: [] },
    schedule: {
      enabled: true,
      researchDay: 1,
      auditDay: 4,
      hourUtc: 4,
      minuteUtc: 30,
      ticketsPerResearch: 5,
      auditTicketsMax: 5,
      writerAutoPickup: true,
      articlesPerWeek: 3,
    },
    qa: {
      maxReadingGrade: 7,
      minScore: 32,
      maxRewrites: 2,
      banEmDash: true,
      minWords: 1600,
      minImages: 1,
    },
  };
}

/** Deep-merge stored config over defaults so new fields always have a value. */
export function withDefaults(stored: Partial<SiteConfig> | null | undefined): SiteConfig {
  const d = defaultSiteConfig();
  const s = stored ?? {};
  return {
    ...d,
    ...s,
    business: { ...d.business, ...(s.business ?? {}) },
    market: { ...d.market, ...(s.market ?? {}) },
    llm: {
      ...d.llm,
      ...(s.llm ?? {}),
      taskModels: { ...((s.llm?.provider ?? d.llm.provider) === "anthropic" ? DEFAULT_TASK_MODELS : {}), ...(s.llm?.taskModels ?? {}) },
    },
    gsc: { ...d.gsc, ...(s.gsc ?? {}) },
    posthog: { ...d.posthog, ...(s.posthog ?? {}) },
    cms: { ...(s.cms ?? {}) },
    platform: { ...d.platform, ...(s.platform ?? {}) },
    markdownFormat: { ...d.markdownFormat, ...(s.markdownFormat ?? {}) },
    screenshots: { ...d.screenshots, ...(s.screenshots ?? {}) },
    keywords: { ...d.keywords, ...(s.keywords ?? {}) },
    serp: { ...d.serp, ...(s.serp ?? {}) },
    analytics: { ...d.analytics, ...(s.analytics ?? {}) },
    aiVisibility: {
      ...d.aiVisibility,
      ...(s.aiVisibility ?? {}),
      engines: { ...d.aiVisibility.engines, ...(s.aiVisibility?.engines ?? {}) },
    },
    calendar: { ...d.calendar, ...(s.calendar ?? {}) },
    // Schedules saved before minuteUtc existed keep their hour, so a missing minute means :00.
    schedule: s.schedule ? { ...d.schedule, ...s.schedule, minuteUtc: s.schedule.minuteUtc ?? 0 } : d.schedule,
    qa: { ...d.qa, ...(s.qa ?? {}) },
    ctas: s.ctas ?? d.ctas,
    conversionUrls: s.conversionUrls ?? d.conversionUrls,
  };
}

// ---- Marketing site types (publishing targets) ----

export type CmsField = {
  key: string;
  label: string;
  secret?: boolean;
  required?: boolean;
  placeholder?: string;
  help?: string;
};

export type CmsType = {
  id: string;
  label: string;
  description: string;
  fields: CmsField[];
};

export const CMS_TYPES: CmsType[] = [
  {
    id: "manual",
    label: "Manual",
    description: "Approved articles wait in Ready. You publish them on your website and mark them published.",
    fields: [],
  },
  {
    id: "wordpress",
    label: "WordPress",
    description: "Send finished articles to your WordPress site as a draft, or publish them after you review. Updates to an existing page keep its address.",
    fields: [
      { key: "url", label: "WordPress address", required: true, placeholder: "https://example.com" },
      { key: "user", label: "WordPress username", required: true },
      { key: "appPassword", label: "Application password", secret: true, required: true, help: "Create it in WordPress under Users > Profile > Application Passwords." },
    ],
  },
];

export function getCmsType(id: string): CmsType {
  return CMS_TYPES.find((c) => c.id === id) ?? CMS_TYPES[CMS_TYPES.length - 1];
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const COUNTRY_CODES: Record<string, string> = {
  "united states": "us", usa: "us", india: "in", "united kingdom": "gb", uk: "gb", canada: "ca", australia: "au",
  germany: "de", france: "fr", spain: "es", italy: "it", netherlands: "nl", brazil: "br", mexico: "mx", japan: "jp",
  singapore: "sg", "united arab emirates": "ae", "south africa": "za", ireland: "ie", "new zealand": "nz", sweden: "se",
  norway: "no", denmark: "dk", poland: "pl", portugal: "pt", indonesia: "id", philippines: "ph", malaysia: "my",
  "saudi arabia": "sa", nigeria: "ng", pakistan: "pk", bangladesh: "bd", switzerland: "ch", austria: "at", belgium: "be",
};

/** Two-letter country code (for example "us", "in") from a location name. Defaults to "us". */
export function countryCode(locationName: string): string {
  const k = locationName.trim().toLowerCase();
  if (/^[a-z]{2}$/.test(k)) return k;
  return COUNTRY_CODES[k] ?? "us";
}
