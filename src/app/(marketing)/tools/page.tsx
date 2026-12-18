import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { breadcrumbLd, JsonLd } from "@/components/marketing/json-ld";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS, TOOL_CATEGORIES, type ToolCategory } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free tools for AI search and SEO",
  description: "Free tools to check whether AI tools can read your site, make an llms.txt file, create schema markup and test how ChatGPT and Google AI talk about your business. No sign-up.",
  alternates: { canonical: "/tools" },
};

const INDEX_FAQ = [
  { q: "Are the free tools really free?", a: "Yes. Every tool here is free and needs no sign-up, no card and no email. Some tools have a small daily limit so the service stays fast for everyone." },
  { q: "Do you save the sites or pages I enter?", a: "No. The checkers read public pages to build your result, and the generators run in your browser. Nothing you enter is kept on our side." },
  { q: "Which tool should I start with?", a: "Start with the AI crawler checker. If AI bots are blocked, nothing else matters. Then run the AI visibility report for the full picture." },
  { q: "Can I use the results with my own team or client?", a: "Yes. The results are yours. Each tool page says what it checks, so you can explain the findings to anyone." },
];

const CATEGORY_ORDER: ToolCategory[] = ["check", "build", "test"];

export default function ToolsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-14">
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Free tools", path: "/tools" },
        ])}
      />
      <p className="text-sm font-semibold text-brand-600">Free tools</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-gray-900">All free tools for AI search</h1>
      <p className="mt-3 max-w-2xl text-lg text-gray-600">
        Check, build and test the things AI answer tools rely on. Enter a URL or paste some text and get an answer in under a minute. No login, no email, no gate.
      </p>

      {CATEGORY_ORDER.map((cat) => {
        const tools = FREE_TOOLS.filter((t) => t.category === cat);
        return (
          <section key={cat} aria-labelledby={`cat-${cat}`} className="mt-12">
            <h2 id={`cat-${cat}`} className="text-xl font-semibold text-gray-900">
              {TOOL_CATEGORIES[cat].title}
            </h2>
            <p className="mt-1 text-sm text-gray-600">{TOOL_CATEGORIES[cat].text}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {tools.map((t) => (
                <Link
                  key={t.href}
                  href={t.href}
                  className="group flex gap-4 rounded-xl border border-gray-200 bg-white p-6 transition-colors hover:border-brand-300"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <t.icon className="size-5" aria-hidden />
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900 group-hover:text-brand-700">{t.title}</span>
                      {t.featured && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">Popular</span>}
                    </span>
                    <span className="mt-1 text-sm text-gray-600">{t.description}</span>
                    <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      Open tool <ArrowRight className="size-4" aria-hidden />
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}

      <HowItWorks
        steps={[
          { title: "Pick a tool", text: "Choose the question you want answered, such as whether AI bots can read your site or what buyers ask." },
          { title: "Enter your site or text", text: "Type a domain or paste a page or product description. Nothing needs an account." },
          { title: "Act on the result", text: "Each tool shows what to fix first and why. Copy the file, markup or log it gives you and put it to work." },
        ]}
      />
      <FaqSection faq={INDEX_FAQ} />
    </main>
  );
}
