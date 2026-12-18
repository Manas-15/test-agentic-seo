import type { Metadata } from "next";
import { SupportForm } from "@/components/support-form";

export const metadata: Metadata = {
  title: "Contact support",
  description: "Send a message to AgenticSEO support. We reply by email, usually within two working days.",
  alternates: { canonical: "/support" },
};

const KINDS = ["support", "feedback", "feature_request"] as const;

/** /support?kind=feedback or ?kind=feature_request preselects the matching type. */
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const initialKind = KINDS.find((k) => k === kind) ?? "support";
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900">Contact support</h1>
      <p className="mt-3 text-gray-700">Tell us what happened, what you think of AgenticSEO, or what you would like us to build. We reply by email, usually within two working days.</p>
      <div className="mt-8">
        <SupportForm initialKind={initialKind} />
      </div>
    </main>
  );
}
