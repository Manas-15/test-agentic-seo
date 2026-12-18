import { requireSite } from "@/lib/auth";
import { decryptSecrets } from "@/lib/crypto";
import { withDefaults } from "@/lib/site-config";
import { checkFactsAction, saveSettingsAction, suggestProfileAction, testConnectionAction } from "@/app/actions";
import type { BusinessFieldDef } from "@/components/forms";

/** The settings tabs, in the order of the sidebar and the setup checklist. Each one is its own page. */
const ALL_SETTINGS_TABS = [
  { slug: "general", label: "General" },
  { slug: "business", label: "Business" },
  { slug: "members", label: "Members" },
  { slug: "conversions", label: "CTAs" },
  { slug: "publishing", label: "Publishing" },
  { slug: "integrations", label: "Integrations" },
  { slug: "agents", label: "Agents" },
  { slug: "ai-prompts", label: "AI prompts" },
  { slug: "services", label: "Data services" },
  { slug: "schedule", label: "Schedule" },
  { slug: "qa", label: "QA rules" },
] as const;

export const SETTINGS_TABS = ALL_SETTINGS_TABS;

export function keyEmail(json?: string) {
  try {
    return json ? String(JSON.parse(json).client_email ?? "") : "";
  } catch {
    return "";
  }
}

/** Shows the last 4 characters of a saved secret. */
export function mask(v?: string) {
  return v ? `••••${v.slice(-4)}` : undefined;
}

export const BUSINESS_FIELDS: BusinessFieldDef[] = [
  { key: "description", label: "What the business does", rows: 4 },
  { key: "audience", label: "Ideal customers", rows: 4, placeholder: "Who buys, their role, company size, their problems" },
  { key: "products", label: "Products and services", rows: 4 },
  { key: "productFacts", label: "Approved product facts", rows: 15, fixedHeight: true, help: "Pricing, free trial wording, file limits, account rules, features, compliance. One per line. QA fails any product number that is not here." },
  {
    key: "docPages",
    label: "Documentation pages",
    rows: 3,
    help: "One URL per line: pricing, privacy, security, data handling, help. Articles must link these next to privacy and data claims, and QA compares facts with them.",
    placeholder: "https://example.com/pricing\nhttps://example.com/privacy",
  },
  { key: "prohibitedClaims", label: "Prohibited claims", rows: 3, placeholder: "Never say we are the cheapest. Never promise tax savings." },
  { key: "voice", label: "Brand voice", rows: 3 },
  { key: "bannedPhrases", label: "Banned words and phrases", rows: 3, help: "Comma separated. QA fails a draft that uses any of them." },
  { key: "competitors", label: "Competitors", rows: 3, help: "Names and URLs." },
  { key: "seedTopics", label: "Seed topics for keyword research", rows: 3, help: "Comma or line separated.", placeholder: "payroll software, salary slip format, PF calculation" },
  { key: "avoidTopics", label: "Topics to avoid", rows: 3 },
  {
    key: "writingSkill",
    label: "Writing skill (skill.md)",
    rows: 14,
    fixedHeight: true,
    help: "Paste the contents of your skill.md: how to structure articles, tone, examples to follow, what to avoid. The writer follows it, but the brief, approved product facts and QA rules always win. Up to 20,000 characters.",
    placeholder: "---\nname: our-blog-style\n---\n\n# How we write\n- Open with the answer...",
  },
];

export function Check({ name, label, checked, help, disabled }: { name: string; label: string; checked: boolean; help?: string; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} disabled={disabled} className="mt-0.5" />
      <span>
        {label}
        {help && <span className="block text-xs text-gray-500">{help}</span>}
      </span>
    </label>
  );
}

/** Loads the site and what every settings page needs: its config, decrypted keys, and the actions bound to it. */
export async function loadSettings(siteId: string) {
  const { site } = await requireSite(siteId);
  const c = withDefaults(site.config);
  const s = decryptSecrets(site.secrets);
  const origin = site.siteUrl.replace(/\/$/, "");
  const host = new URL(site.siteUrl).hostname.replace(/^www\./, "");
  return {
    site,
    c,
    s,
    origin,
    host,
    save: (section: string) => saveSettingsAction.bind(null, site.id, section),
    test: (which: string) => testConnectionAction.bind(null, site.id, which),
    suggest: suggestProfileAction.bind(null, site.id),
    checkFacts: checkFactsAction.bind(null, site.id),
  };
}
