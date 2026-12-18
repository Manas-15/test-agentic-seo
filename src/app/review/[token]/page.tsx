import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addPublicNoteAction } from "@/app/actions";
import { markdownToHtml, resolveAssets } from "@/lib/publishers/render";
import { ReviewBoard } from "@/components/review";
import { RecaptchaNotice, RecaptchaScript } from "@/components/recaptcha";

export const metadata = { title: "Review draft", robots: { index: false, follow: false } };

export default async function PublicReview({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [link] = await db
    .select()
    .from(schema.reviewLinks)
    .where(and(eq(schema.reviewLinks.token, token), isNull(schema.reviewLinks.revokedAt)))
    .limit(1);

  if (!link) {
    return (
      <main className="flex flex-1 items-center justify-center p-8 text-center text-sm text-gray-600">
        This review link is not active. Ask the team for a new one.
      </main>
    );
  }

  const [site] = await db.select({ name: schema.sites.name }).from(schema.sites).where(eq(schema.sites.id, link.siteId));
  const [article] = await db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, link.ticketId))
    .orderBy(desc(schema.articles.version))
    .limit(1);
  const notes = await db
    .select()
    .from(schema.reviewNotes)
    .where(eq(schema.reviewNotes.ticketId, link.ticketId))
    .orderBy(asc(schema.reviewNotes.createdAt));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <RecaptchaScript />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-4">
        <div>
          <div className="text-xs text-gray-500">{site?.name} · draft for review</div>
          <div className="text-sm text-gray-700">Read the draft. Select any text to add a note. You cannot change the draft.</div>
        </div>
        {article && <span className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">Version {article.version}</span>}
      </div>
      {article ? (
        <ReviewBoard
          mode="public"
          title={article.title}
          html={markdownToHtml(resolveAssets(article.bodyMarkdown, (id) => `/api/assets/${id}`))}
          currentVersion={article.version}
          notes={notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }))}
          addNote={addPublicNoteAction.bind(null, token)}
        />
      ) : (
        <p className="text-sm text-gray-600">There is no draft yet.</p>
      )}
      <div className="mt-8">
        <RecaptchaNotice />
      </div>
    </main>
  );
}
