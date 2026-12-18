import type { Metadata } from "next";
import { BuyerQuestionsForm } from "@/components/marketing/buyer-questions-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free finder: the questions buyers ask AI tools",
  description: "Describe what you sell and get eight questions buyers type into ChatGPT and Google. Use them to check whether AI tools recommend your business. Free.",
  alternates: { canonical: "/tools/buyer-questions" },
};

export default function BuyerQuestionsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Which questions should I track?</h1>
      <p className="mt-3 text-gray-700">
        Buyers ask AI tools questions like &quot;best tool for freelancers&quot; or &quot;alternatives to a competitor&quot;. Describe what you sell and get eight
        questions to test.
      </p>
      <div className="mt-8">
        <BuyerQuestionsForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/buyer-questions"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/buyer-questions"].faq} />
    </main>
  );
}
