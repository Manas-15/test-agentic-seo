import type { Metadata } from "next";
import Link from "next/link";
import { AiVisibilityForm } from "@/components/marketing/ai-visibility-form";
import { AI_VISIBILITY_DAILY_LIMIT, AI_VISIBILITY_UNLIMITED, usesRemaining, visitorKey } from "@/lib/tool-usage";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free AI visibility report: is your site ready for ChatGPT and Google AI?",
  description: "Enter your website to see how ready it is for AI search: crawler access, title, description and structured data. Free, no sign-up.",
  alternates: { canonical: "/tools/ai-visibility-report" },
};

const YOU_WILL_SEE = [
  "Your prompt visibility score out of 100",
  "Your AI visibility readiness score out of 100",
  "Which AI search crawlers your robots.txt allows",
  "Whether your title, description and H1 are in place",
  "Whether your site has structured data and an llms.txt file",
  "A plan to improve, with the full report",
  "A downloadable PDF report with every check and a month-by-month plan for AI readiness, AEO, GEO and SEO",
];

export default async function AiVisibilityCheckPage() {
  const remaining = AI_VISIBILITY_UNLIMITED ? Number.POSITIVE_INFINITY : await usesRemaining(await visitorKey("ai-visibility"), AI_VISIBILITY_DAILY_LIMIT);
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
        <nav className="text-sm text-gray-600">
          <Link href="/tools" className="hover:text-gray-900">Free tools</Link>
          <span className="mx-2 text-gray-400">/</span>
          <span className="text-gray-500">AI visibility report</span>
        </nav>

        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Free AI visibility report</h1>
        <p className="mt-3 text-sm text-gray-600">Free, no sign-up. Reads only the public pages of the site you enter.</p>
        <p className="mt-4 text-gray-700">
          Check how ready your website is for AI answer tools such as ChatGPT, Gemini, Perplexity and Google AI Overviews. Find the gaps that stop AI
          tools from reading and citing your pages.
        </p>

        <div className="mt-8">
          <AiVisibilityForm initialRemaining={remaining} limit={AI_VISIBILITY_UNLIMITED ? null : AI_VISIBILITY_DAILY_LIMIT} />
        </div>

        <hr className="my-12 border-gray-200" />

        <section>
          <h2 className="text-lg font-semibold text-gray-900">You will see</h2>
          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            {YOU_WILL_SEE.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden className="text-brand-600">✓</span>
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm text-gray-700">
            Need to improve AI visibility? See the{" "}
            <Link href="/services" className="font-medium text-brand-700 underline underline-offset-4 hover:text-brand-800">AgenticSEO services</Link>.
          </p>
        </section>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/ai-visibility-report"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/ai-visibility-report"].faq} />
    </main>
  );
}
