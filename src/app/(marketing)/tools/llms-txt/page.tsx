import type { Metadata } from "next";
import { LlmsTxtForm } from "@/components/marketing/llms-txt-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free llms.txt generator for your website",
  description: "Make an llms.txt file in a minute. List your key pages with a short note, and copy a file ready to place at the root of your domain. Free, no sign-up.",
  alternates: { canonical: "/tools/llms-txt" },
};

export default function LlmsTxtPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Free llms.txt generator</h1>
      <p className="mt-3 text-gray-700">
        An llms.txt file is a short, plain Markdown map of the pages you most want AI tools to read. Fill in your name, a one-line summary and your key pages.
        The file is built in your browser. Nothing is saved.
      </p>
      <div className="mt-8">
        <LlmsTxtForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/llms-txt"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/llms-txt"].faq} />
    </main>
  );
}
