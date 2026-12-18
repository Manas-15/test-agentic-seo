import type { Metadata } from "next";
import { confirmNewsletterAction } from "@/app/newsletter/actions";

export const metadata: Metadata = {
  title: "Confirm your newsletter subscription",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, { title: string; body: string }> = {
  done: { title: "You are subscribed", body: "Thanks, your address is confirmed. We use it only for the AgenticSEO blog newsletter." },
  expired: { title: "This link has expired", body: "Sign up again on the blog and we will send a new confirmation link." },
  invalid: { title: "This link is not valid", body: "Check that you opened the full link from the email, or sign up again on the blog." },
};

/**
 * Landing page for the link in the newsletter confirmation email. The button confirms the address, so mail scanners
 * that open links in the background cannot subscribe someone by accident.
 */
export default async function ConfirmNewsletterPage({ searchParams }: { searchParams: Promise<{ token?: string; status?: string }> }) {
  const { token, status } = await searchParams;
  const result = status ? MESSAGES[status] : undefined;

  if (result) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{result.title}</h1>
        <p className="mt-3 text-gray-600">{result.body}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Confirm your subscription</h1>
      <p className="mt-3 text-gray-600">Press the button to start receiving new articles by email.</p>
      {token ? (
        <form action={confirmNewsletterAction} className="mt-8">
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="rounded-md bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            Confirm my subscription
          </button>
        </form>
      ) : (
        <p className="mt-8 text-sm text-gray-600">This page needs the link from your confirmation email.</p>
      )}
    </main>
  );
}
