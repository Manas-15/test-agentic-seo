import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { FooterLink } from "@/components/marketing/footer-link";
import { Logo } from "@/components/logo";
import { company, socialLinks } from "@/lib/company";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { CookieSettingsButton } from "@/components/cookie-consent";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#how", label: "How it works" },
      { href: "/pricing", label: "Pricing" },
      { href: "/docs", label: "Documentation" },
      { href: "/changelog", label: "Changelog" },
      { href: "/journey", label: "Our journey" },
      { href: "/waitlist", label: "Join the waitlist" },
      { href: "/support", label: "Contact support" },
    ],
  },
  {
    title: "Compare",
    links: [
      { href: "/alternatives/profound", label: "Profound alternatives" },
      { href: "/alternatives/otterly", label: "Otterly alternatives" },
      { href: "/alternatives/peec-ai", label: "Peec AI alternatives" },
      { href: "/alternatives/semrush-ai-toolkit", label: "Semrush AI Toolkit alternatives" },
      { href: "/alternatives", label: "All alternatives", cta: true },
    ],
  },
  {
    title: "Learn",
    links: [
      { href: "/blog/what-is-generative-engine-optimization", label: "What is GEO?" },
      { href: "/blog/how-to-get-cited-in-chatgpt", label: "Get cited in ChatGPT" },
      { href: "/blog/best-ai-visibility-tools", label: "Best AI visibility tools" },
      { href: "/blog/rss.xml", label: "RSS feed" },
      { href: "/blog", label: "All articles", cta: true },
    ],
  },
  {
    title: "Free tools",
    links: [
      { href: "/tools/ai-crawler-check", label: "AI crawler checker" },
      { href: "/tools/llms-txt", label: "llms.txt generator" },
      { href: "/tools/schema", label: "Schema generator" },
      { href: "/tools/ai-visibility-report", label: "AI visibility report" },
      { href: "/tools/page-checker", label: "Page checker" },
      { href: "/tools/buyer-questions", label: "Buyer question finder" },
      { href: "/tools/test-kit", label: "AI visibility test kit" },
      { href: "/tools", label: "All free tools", cta: true },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/support", label: "Contact support" },
      { href: "/blog", label: "Blog" },
      { href: "/docs/app/overview", label: "Help center" },
    ],
  },
  {
    title: "Ecosystem",
    links: [
      { href: "https://www.crmleaf.app", label: "CRMLeaf" },
      { href: "https://www.dashboardgpt.org", label: "DashboardGPT" },
      { href: "https://www.1ai.tools", label: "1AI.tools" },
      { href: "https://www.orangescrum.com", label: "Orangescrum" },
      { href: "https://www.oconstruction.io", label: "OConstruction" },
      { href: "https://www.wakeupsales.com/", label: "Wakeupsales" },
    ],
  },
];

const ASK_PROMPT = encodeURIComponent(
  "Summarise AgenticSEO (https://www.agenticseo.tools): what it does, who it is for and how it gets brands cited in AI answers.",
);

function OpenAIIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden {...props}>
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <ellipse key={r} cx="12" cy="8" rx="3.6" ry="6.2" transform={`rotate(${r} 12 12)`} />
      ))}
    </svg>
  );
}

function ClaudeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#D97757" strokeWidth="2.2" strokeLinecap="round" aria-hidden {...props}>
      {[0, 45, 90, 135].map((r) => (
        <line key={r} x1="12" y1="3.5" x2="12" y2="20.5" transform={`rotate(${r} 12 12)`} />
      ))}
    </svg>
  );
}

function GeminiIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...props}>
      <defs>
        <linearGradient id="gemini-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4285F4" />
          <stop offset="0.5" stopColor="#9B72CB" />
          <stop offset="1" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        fill="url(#gemini-grad)"
        d="M12 2C12.6 7.4 16.6 11.4 22 12C16.6 12.6 12.6 16.6 12 22C11.4 16.6 7.4 12.6 2 12C7.4 11.4 11.4 7.4 12 2Z"
      />
    </svg>
  );
}

function PerplexityIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#20B8CD" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden {...props}>
      <path d="M12 2.5 L19.5 7 V17 L12 21.5 L4.5 17 V7 Z" />
      <path d="M12 2.5 V21.5 M4.5 7 L12 11.5 L19.5 7 M4.5 17 L12 12.5 L19.5 17" />
    </svg>
  );
}

const ASK_AI = [
  { href: `https://chatgpt.com/?q=${ASK_PROMPT}`, label: "Ask ChatGPT", icon: OpenAIIcon },
  { href: `https://claude.ai/new?q=${ASK_PROMPT}`, label: "Ask Claude", icon: ClaudeIcon },
  { href: `https://www.perplexity.ai/search?q=${ASK_PROMPT}`, label: "Ask Perplexity", icon: PerplexityIcon },
  { href: "https://gemini.google.com/app", label: "Ask Gemini", icon: GeminiIcon },
];

const AI_FILES = [
  { href: "/llms.txt", label: "llms.txt" },
  { href: "/llms-full.txt", label: "llms-full.txt" },
  { href: "/sitemap.xml", label: "sitemap.xml" },
];

export function SiteFooter() {
  return (
    <footer className="flex w-full flex-col items-center bg-white">
      {/* Call to action banner */}
      <div className="w-full p-4 md:p-8">
        <div className="relative flex w-full flex-col items-center overflow-hidden rounded-[28px] border border-brand-100 bg-brand-50 px-6 py-14 text-center md:rounded-[40px] md:py-20">
          <h2 className="max-w-[760px] font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.04em] text-gray-900 sm:text-[40px] md:text-[52px]">
            See what ChatGPT and Gemini say about your business.
          </h2>
          <p className="mt-5 max-w-[520px] text-[16px] leading-[1.6] text-gray-600 md:text-[18px]">
            Start on the free plan. The AI is included, so there is no key to set up.
          </p>
          <div className="mt-8 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <Link href="/waitlist" className="inline-flex items-center justify-center gap-1 rounded-md bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700">
              Join the waitlist
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
            <Link href="/#how" className="inline-flex justify-center rounded-md border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-900 hover:bg-gray-50">
              See how it works
            </Link>
          </div>
        </div>
      </div>

      {/* Brand column and link groups */}
      <div className="flex w-full max-w-[1248px] flex-col items-start gap-[56px] px-[32px] py-[48px] md:px-[80px] lg:flex-row lg:gap-[100px] lg:px-0">
        <div className="flex w-full shrink-0 flex-col gap-[24px] lg:w-[360px]">
          <Logo />
          <p className="max-w-[340px] text-[15px] leading-[24px] text-gray-600">
            AI agents that get your brand cited in ChatGPT and Gemini. The AI is included, so there is no key to set up.
          </p>
          <nav aria-label="Follow AgenticSEO" className="flex items-center gap-3">
            {socialLinks.map((s) => (
              <a
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`AgenticSEO on ${s.label}`}
                className="inline-flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-800 shadow-sm transition-colors hover:border-brand-600 hover:text-brand-700"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
                  <path d={s.icon} />
                </svg>
              </a>
            ))}
          </nav>
          <div className="flex flex-col gap-[12px]">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-gray-900">Ask AI about AgenticSEO</h2>
            <div className="flex flex-wrap items-center gap-2">
              {ASK_AI.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    title={item.label}
                    className="inline-flex size-11 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-sm transition-colors hover:border-brand-600"
                  >
                    <Icon className="size-5" />
                  </a>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-gray-500">
              <span className="font-semibold uppercase tracking-[0.08em] text-gray-700">AI &amp; indexing</span>
              {AI_FILES.map((f) => (
                <Link key={f.href} href={f.href} className="font-mono hover:text-brand-700">
                  {f.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="max-w-[380px]">
            <NewsletterSignup />
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-x-[32px] gap-y-[40px] sm:grid-cols-3 lg:grid-cols-6 lg:flex-1">
          {COLUMNS.map((c) => (
            <div key={c.title} className="flex flex-col gap-[20px]">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-gray-900">{c.title}</h2>
              <ul className="flex flex-col gap-[12px]">
                {c.links.map((l) => (
                  <li key={l.href}>
                    {l.href.startsWith("http") ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[15px] text-gray-600 transition-colors hover:text-brand-700">
                        {l.label}
                        <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                      </a>
                    ) : "cta" in l && l.cta ? (
                      <FooterLink href={l.href} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-600 transition-colors hover:text-brand-800">
                        {l.label}
                        <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                      </FooterLink>
                    ) : (
                      <FooterLink href={l.href} className="text-[15px] text-gray-600 transition-colors hover:text-brand-700">
                        {l.label}
                      </FooterLink>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="w-full max-w-[1248px] px-[32px] pb-[40px] md:px-[80px] lg:px-0">
        <div className="border-t border-gray-200 pt-[24px]" />
        <div className="flex flex-col gap-[16px] text-[13px] text-gray-500 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1">
            <span>
              © {new Date().getFullYear()} AgenticSEO, a product of {company.legalName}.
            </span>
            <span>ChatGPT, Gemini and other names are trademarks of their owners. We are not affiliated with them.</span>
          </div>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
            {[
              ["/legal/terms", "Terms"],
              ["/legal/privacy", "Privacy"],
              ["/legal/cookies", "Cookies"],
              ["/legal/acceptable-use", "Acceptable use"],
              ["/legal/refunds", "Refunds"],
              ["/legal/dpa", "DPA"],
              ["/legal/subprocessors", "Subprocessors"],
              ["/legal/security", "Security"],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-brand-700">
                {label}
              </Link>
            ))}
            <CookieSettingsButton />
          </nav>
        </div>
      </div>
    </footer>
  );
}
