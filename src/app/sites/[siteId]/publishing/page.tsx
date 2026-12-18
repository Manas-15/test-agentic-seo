import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { Card, Empty, PageHeader, timeAgo } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { publisherFor } from "@/lib/publishers";

export const metadata = { title: "Publishing" };

/** Every try to send an article to the site's CMS, newest first. */
export default async function PublishingHistoryPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const rows = await db
    .select({ p: schema.publications, number: schema.tickets.number, title: schema.tickets.title })
    .from(schema.publications)
    .innerJoin(schema.tickets, eq(schema.tickets.id, schema.publications.ticketId))
    .where(eq(schema.publications.siteId, site.id))
    .orderBy(desc(schema.publications.createdAt))
    .limit(100);
  const connected = Boolean(publisherFor(site));
  const ok = rows.filter((r) => r.p.status === "success").length;
  const failed = rows.filter((r) => r.p.status === "failed").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publishing"
        subtitle={connected ? "Every time an article was sent to WordPress: what happened, and where it is now." : "Articles are published by hand. Connect WordPress in Settings > Publishing to send them from here."}
        actions={
          <Link href={`/sites/${site.id}/settings/publishing`} className="text-sm text-brand-700 underline">
            Publishing settings
          </Link>
        }
      />
      {rows.length === 0 ? (
        <Empty>Nothing has been sent yet. Open an article in Ready and click Save as draft or Review and publish.</Empty>
      ) : (
        <Card title={`${rows.length} tries: ${ok} worked, ${failed} failed`}>
          <ul className="divide-y divide-gray-100 text-sm">
            {rows.map(({ p, number, title }) => (
              <li key={p.id} className="flex flex-wrap items-start gap-3 py-3">
                <Badge variant={p.status === "success" ? "secondary" : p.status === "failed" ? "destructive" : "outline"}>
                  {p.status === "success" ? (p.mode === "draft" ? "Draft saved" : p.action === "updated" ? "Page updated" : "Published") : p.status === "failed" ? "Failed" : "Sending"}
                </Badge>
                <div className="min-w-0 flex-1">
                  <Link href={`/sites/${site.id}/tickets/${p.ticketId}`} className="font-medium hover:underline">
                    #{number} {title}
                  </Link>
                  <div className="text-xs text-gray-500">
                    Draft v{p.articleVersion} · {timeAgo(p.createdAt)}
                  </div>
                  {p.error && <div className="mt-1 text-xs text-red-700">{p.error}</div>}
                  {p.notes.map((n) => (
                    <div key={n} className="text-xs text-gray-500">
                      {n}
                    </div>
                  ))}
                </div>
                {p.status === "success" && (
                  <div className="flex gap-3 text-xs">
                    {p.editUrl && (
                      <a className="text-brand-700 underline" href={p.editUrl} target="_blank" rel="noreferrer">
                        Open in WordPress
                      </a>
                    )}
                    {p.remoteUrl && p.mode === "publish" && (
                      <a className="text-brand-700 underline" href={p.remoteUrl} target="_blank" rel="noreferrer">
                        View page
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
