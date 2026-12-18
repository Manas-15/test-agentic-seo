import type { Metadata } from "next";
import { PageCheckerForm } from "@/components/marketing/page-checker-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free page checker for AI search and SEO",
  description: "Paste a page and check it against the rules AI tools and search engines use: answer first, reading level, keyword placement, links and calls to action. Free, no sign-up.",
  alternates: { canonical: "/tools/page-checker" },
};

export default function PageCheckerPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Free page checker</h1>
      <p className="mt-3 text-gray-700">
        Paste a page you want cited or recommended. The checker tells you what to fix first, why it matters and the steps to fix each item. It is free and needs no
        sign-up.
      </p>
      <div className="mt-8">
        <PageCheckerForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/page-checker"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/page-checker"].faq} />
    </main>
  );
}
