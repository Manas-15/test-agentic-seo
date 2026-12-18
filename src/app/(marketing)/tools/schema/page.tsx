import type { Metadata } from "next";
import { SchemaForm } from "@/components/marketing/schema-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free schema markup generator: FAQ, article and organization",
  description: "Create valid JSON-LD schema for an FAQ page, an article or your company. Fill in the fields, copy the markup, and check it. Free, no sign-up.",
  alternates: { canonical: "/tools/schema" },
};

export default function SchemaPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Free schema markup generator</h1>
      <p className="mt-3 text-gray-700">
        Schema markup tells search engines and AI tools what a page is about, such as a question list, an article or your company. Pick a type, fill in the
        fields, and copy the markup. It is built in your browser and nothing is saved.
      </p>
      <div className="mt-8">
        <SchemaForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/schema"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/schema"].faq} />
    </main>
  );
}
