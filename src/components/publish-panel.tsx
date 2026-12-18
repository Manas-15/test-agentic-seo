import type { Publication, Ticket } from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PublishButtons } from "@/components/publish-buttons";
import { timeAgo } from "@/components/ui";
import type { FormState } from "@/app/actions";

const UPDATES_EXISTING = new Set(["refresh", "snippet", "internal_links"]);

/** One line per try, newest first: what was sent, the result, and the links. */
export function PublishHistory({ items }: { items: Publication[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="divide-y divide-gray-100 text-sm">
      {items.map((p) => (
        <li key={p.id} className="space-y-1 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={p.status === "success" ? "secondary" : p.status === "failed" ? "destructive" : "outline"}>
              {p.status === "success" ? (p.mode === "draft" ? "Draft saved" : p.action === "updated" ? "Page updated" : "Published") : p.status === "failed" ? "Failed" : "Sending"}
            </Badge>
            <span className="text-xs text-gray-500">
              v{p.articleVersion} · {timeAgo(p.createdAt)}
            </span>
          </div>
          {p.error && <p className="text-xs text-red-700">{p.error}</p>}
          {p.notes.map((n) => (
            <p key={n} className="text-xs text-gray-500">
              {n}
            </p>
          ))}
          {p.status === "success" && (
            <p className="flex flex-wrap gap-3 text-xs">
              {p.editUrl && (
                <a className="text-brand-700 underline" href={p.editUrl} target="_blank" rel="noreferrer">
                  Open in WordPress
                </a>
              )}
              {p.remoteUrl && p.mode === "publish" && (
                <a className="text-brand-700 underline" href={p.remoteUrl} target="_blank" rel="noreferrer">
                  View the page
                </a>
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The side card for an approved article on a site that publishes to WordPress. */
export function PublishPanel({ ticket, run }: { ticket: Ticket; run: (mode: "draft" | "publish") => Promise<FormState> }) {
  const updatesLive = UPDATES_EXISTING.has(ticket.type) && Boolean(ticket.targetUrl);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Send to WordPress</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-gray-600">
          {updatesLive
            ? `This article replaces ${ticket.targetUrl}. It keeps its address. WordPress cannot keep a separate draft of a live page, so read the draft here first, then update it.`
            : "Save it as a draft to check it in WordPress, or publish it now. Images are uploaded to your WordPress media library."}
        </p>
        <PublishButtons run={run} updatesLivePage={updatesLive} canDraft={!updatesLive} targetLabel="WordPress" />
      </CardContent>
    </Card>
  );
}
