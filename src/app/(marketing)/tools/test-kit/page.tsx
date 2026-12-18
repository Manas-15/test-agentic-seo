import type { Metadata } from "next";
import Link from "next/link";
import { TestKitForm } from "@/components/marketing/test-kit-form";
import { FaqSection, HowItWorks } from "@/components/marketing/tool-sections";
import { FREE_TOOLS_BY_HREF } from "@/lib/tools-content";

export const metadata: Metadata = {
  title: "Free AI visibility test kit: a four-week log",
  description: "A free test kit to check whether ChatGPT and Google AI recommend your business. Five buyer questions, a four-week log and a CSV you can download.",
  alternates: { canonical: "/tools/test-kit" },
};

export default function TestKitPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">AI visibility test kit</h1>
      <p className="mt-3 text-gray-700">
        Check whether ChatGPT and Google&apos;s AI name your business for the questions buyers ask. Enter five questions and download a four-week log. The method
        is the same one in our guide to{" "}
        <Link className="font-medium text-brand-700 underline" href="/blog/check-if-chatgpt-recommends-your-business">
          checking whether ChatGPT recommends your business
        </Link>
        .
      </p>
      <div className="mt-8">
        <TestKitForm />
      </div>
            <HowItWorks steps={FREE_TOOLS_BY_HREF["/tools/test-kit"].steps} />
        <FaqSection faq={FREE_TOOLS_BY_HREF["/tools/test-kit"].faq} />
    </main>
  );
}
