import type { Metadata } from "next";
import { CrawlerCheckForm } from "@/components/marketing/crawler-check-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free AI crawler checker: is ChatGPT or Claude allowed on your site?",
  description: "Enter your website to see whether ChatGPT, Claude, Perplexity, Gemini and Google can crawl it, based on your robots.txt. Free, no sign-up.",
  alternates: { canonical: "/tools/ai-crawler-check" },
};

export default function AiCrawlerCheckPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Free AI crawler checker</h1>
      <p className="mt-3 text-gray-700">
        AI answer tools can only recommend pages they are allowed to read. Enter your website to see which AI crawlers your robots.txt allows and which it
        blocks. It is free and needs no sign-up.
      </p>
      <div className="mt-8">
        <CrawlerCheckForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/ai-crawler-check"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/ai-crawler-check"].faq} />
    </main>
  );
}
