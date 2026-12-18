"use client";

import { useState, useTransition } from "react";
import { sendIssueAction, sendTestIssueAction, type IssueResult } from "./actions";

type Post = { slug: string; title: string };

/** Pick a blog post and send it to every confirmed subscriber, or to yourself as a test. Sending asks for confirmation. */
export function IssueSender({ posts, confirmed, ready }: { posts: Post[]; confirmed: number; ready: boolean }) {
  const [slug, setSlug] = useState(posts[0]?.slug ?? "");
  const [result, setResult] = useState<IssueResult | null>(null);
  const [pending, startTransition] = useTransition();
  const post = posts.find((p) => p.slug === slug);

  const run = (action: (slug: string) => Promise<IssueResult>, question?: string) => {
    if (!post) return;
    if (question && !window.confirm(question)) return;
    startTransition(async () => setResult(await action(post.slug)));
  };

  if (posts.length === 0) return <p className="text-sm text-gray-600">There are no blog posts to send yet.</p>;

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Blog post</span>
        <select value={slug} onChange={(e) => setSlug(e.target.value)} className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
          {posts.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      {!ready && <p className="text-sm text-amber-700">Email is not set up. Set EMAIL_PROVIDER, its key and EMAIL_FROM before sending.</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!ready || pending}
          onClick={() => run(sendTestIssueAction)}
          className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
        >
          Send a test to me
        </button>
        <button
          type="button"
          disabled={!ready || pending || confirmed === 0}
          onClick={() =>
            run(
              sendIssueAction,
              `Send "${post?.title}" to ${confirmed} confirmed subscriber${confirmed === 1 ? "" : "s"}? This cannot be undone, and each post can be sent only once.`,
            )
          }
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {pending ? "Sending…" : `Send to ${confirmed} subscriber${confirmed === 1 ? "" : "s"}`}
        </button>
      </div>
      {result && <p className={`text-sm ${result.ok ? "text-brand-700" : "text-red-700"}`}>{result.message}</p>}
    </div>
  );
}
