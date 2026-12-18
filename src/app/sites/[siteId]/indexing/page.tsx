import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { ActionButton } from "@/components/forms";
import { decryptSecrets } from "@/lib/crypto";
import { googleCredential } from "@/lib/integrations/google-credential";
import { withDefaults } from "@/lib/site-config";
import Link from "next/link";
import { Button, Card, Empty, PageHeader } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { createIndexingTicketAction, runIndexingCheckAction, sendTechnicalToDevsAction } from "./actions";

export const metadata = { title: "Indexing" };

const CATEGORY_LABEL = {
  technical: "Technical: send to developers",
  content: "Content: write a ticket",
  ok: "Indexed",
  discovery: "Not found by Google yet",
  unknown: "Needs a look",
} as const;

export default async function IndexingPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  // This page reads Search Console, so it needs the connection.
  const connected = Boolean(googleCredential(decryptSecrets(site.secrets)) && withDefaults(site.config).gsc.property);
  const rows = await db
    .select()
    .from(schema.indexingChecks)
    .where(eq(schema.indexingChecks.siteId, site.id))
    .orderBy(desc(schema.indexingChecks.checkedAt));

  const technical = rows.filter((r) => r.category === "technical");
  const content = rows.filter((r) => r.category === "content");
  const ok = rows.filter((r) => r.category === "ok");
  const unknown = rows.filter((r) => r.category === "unknown");
  const discovery = rows.filter((r) => r.category === "discovery");
  const waitingForDevs = technical.filter((r) => !r.handedOffAt).length;

  // Without Search Console there is nothing to show: same empty state as the Google search results page.
  if (!connected) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Indexing"
          subtitle="Pages Google has not indexed, from Search Console. Each problem is marked technical (for developers) or content (for a writer), with the fix."
          actions={<Button variant="primary" size="sm" disabled title="Connect Search Console first">Check pages now</Button>}
        />
        <Card>
          <Empty>
            Connect Search Console in{" "}
            <Link className="text-brand-700 underline" href={`/sites/${site.id}/settings/integrations`}>
              Settings &gt; Search Console
            </Link>
            . Then this page fills in every day.
          </Empty>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Indexing"
        subtitle="Pages Google has not indexed, from Search Console. Each problem is marked technical (for developers) or content (for a writer), with the fix."
        actions={<ActionButton variant="primary" run={runIndexingCheckAction.bind(null, site.id)}>Check pages now</ActionButton>}
      />

      <div className="grid gap-3 sm:grid-cols-5">
        <Card className="p-4">
          <div className="text-xs text-gray-500">Technical</div>
          <div className="text-2xl font-semibold tabular-nums">{technical.length}</div>
          <div className="text-xs text-gray-500">{waitingForDevs} not yet sent</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Content</div>
          <div className="text-2xl font-semibold tabular-nums">{content.length}</div>
          <div className="text-xs text-gray-500">{content.filter((r) => r.ticketId).length} with a ticket</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Not indexed</div>
          <div className="text-2xl font-semibold tabular-nums">{technical.length + content.length + discovery.length + unknown.length}</div>
          <div className="text-xs text-gray-500">{rows.length} checked so far</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Indexed</div>
          <div className="text-2xl font-semibold tabular-nums">{ok.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500">Needs a look</div>
          <div className="text-2xl font-semibold tabular-nums">{unknown.length}</div>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Empty>No checks yet. Run a check to ask Search Console about your main pages.</Empty>
      ) : (
        <>
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{CATEGORY_LABEL.technical}</h2>
              {waitingForDevs > 0 ? (
                <ActionButton variant="primary" run={sendTechnicalToDevsAction.bind(null, site.id)}>
                  Send {waitingForDevs} to developers
                </ActionButton>
              ) : null}
            </div>
            {technical.length === 0 ? <p className="text-sm text-gray-500">No technical problems found.</p> : null}
            {technical.map((r) => (
              <div key={r.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <a className="font-medium text-brand-700 underline" href={r.url} target="_blank" rel="noreferrer">
                    {new URL(r.url).pathname || "/"}
                  </a>
                  <Badge variant="destructive">Technical</Badge>
                  {r.handedOffAt ? <Badge variant="secondary">Sent to developers</Badge> : null}
                </div>
                <p className="mt-1 text-gray-700">{r.reason}</p>
                <p className="mt-1 text-gray-600">
                  <span className="font-medium">Fix:</span> {r.fix}
                </p>
              </div>
            ))}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-base font-semibold">{CATEGORY_LABEL.content}</h2>
            {content.length === 0 ? <p className="text-sm text-gray-500">No content problems found.</p> : null}
            {content.map((r) => (
              <div key={r.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <a className="font-medium text-brand-700 underline" href={r.url} target="_blank" rel="noreferrer">
                    {new URL(r.url).pathname || "/"}
                  </a>
                  <Badge variant="secondary">Content</Badge>
                  {r.ticketId ? <Badge variant="outline">Ticket created</Badge> : null}
                </div>
                <p className="mt-1 text-gray-700">{r.reason}</p>
                <p className="mt-1 text-gray-600">
                  <span className="font-medium">Fix:</span> {r.fix}
                </p>
                {!r.ticketId ? (
                  <div className="mt-2">
                    <ActionButton size="sm" variant="secondary" run={createIndexingTicketAction.bind(null, site.id, r.id)}>
                      Create a content ticket
                    </ActionButton>
                  </div>
                ) : null}
              </div>
            ))}
          </Card>

          {discovery.length > 0 ? (
            <Card className="space-y-3 p-4">
              <h2 className="text-base font-semibold">{CATEGORY_LABEL.discovery}</h2>
              <p className="text-sm text-gray-600">Google does not know these addresses yet. This is not an error on the page. Google simply has not been told about it, so it cannot list it.</p>
              {discovery.map((r) => (
                <div key={r.id} className="rounded-md border p-3 text-sm">
                  <a className="font-medium text-brand-700 underline" href={r.url} target="_blank" rel="noreferrer">
                    {new URL(r.url).pathname || "/"}
                  </a>
                  <p className="mt-1 text-gray-700">{r.reason}</p>
                  <p className="mt-1 text-gray-600">
                    <span className="font-medium">What to do:</span> {r.fix}
                  </p>
                </div>
              ))}
            </Card>
          ) : null}

          {unknown.length > 0 ? (
            <Card className="space-y-2 p-4">
              <h2 className="text-base font-semibold">{CATEGORY_LABEL.unknown}</h2>
              {unknown.map((r) => (
                <div key={r.id} className="text-sm">
                  <span className="font-medium">{r.url}</span>: {r.reason}
                </div>
              ))}
            </Card>
          ) : null}

          <p className="text-xs text-gray-500">
            {ok.length} page{ok.length === 1 ? "" : "s"} indexed out of {rows.length} checked. Search Console&apos;s own Page indexing report counts every page it knows about, so its totals can be higher. Each run checks the next batch of your most important pages, and a full check takes several runs.
          </p>
        </>
      )}
    </div>
  );
}
