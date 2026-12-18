import type { Metadata } from "next";
import { unsubscribeNewsletterAction } from "@/app/newsletter/actions";

export const metadata: Metadata = {
  title: "Unsubscribe from the newsletter",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, { title: string; body: string }> = {
  done: { title: "You are unsubscribed", body: "You will not get the AgenticSEO newsletter. You can subscribe again on the blog." },
  invalid: { title: "This link is not valid", body: "Open the full unsubscribe link from the newsletter, or ask us to remove your address." },
};

/**
 * Unsubscribe page linked from each newsletter issue. The button confirms the unsubscribe, so mail scanners that open
 * links in the background cannot remove someone by accident.
 */
export default async function UnsubscribeNewsletterPage({ searchParams }: { searchParams: Promise<{ token?: string; status?: string }> }) {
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
      <h1 className="text-2xl font-semibold tracking-tight">Unsubscribe from the newsletter?</h1>
      <p className="mt-3 text-gray-600">You will stop getting the AgenticSEO newsletter at this address.</p>
      {token ? (
        <form action={unsubscribeNewsletterAction} className="mt-8">
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="rounded-md bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            Unsubscribe
          </button>
        </form>
      ) : (
        <p className="mt-8 text-sm text-gray-600">This page needs the link from the newsletter.</p>
      )}
    </main>
  );
}
