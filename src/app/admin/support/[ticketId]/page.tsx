import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { replySupportAction, setSupportStatusAction } from "@/app/admin/support/actions";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { SUPPORT_STATUSES } from "@/db/schema";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionButton, ActionForm } from "@/components/forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { day } from "../../admin-ui";
import { SUPPORT_KIND_LABEL } from "@/lib/support-kinds";

export const metadata: Metadata = { title: "Admin: ticket" };

export default async function AdminTicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const user = await requireAdmin();
  const { ticketId } = await params;
  const db = await getDb();
  const [ticket] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, ticketId)).limit(1);
  if (!ticket) notFound();
  const messages = await db
    .select()
    .from(schema.supportMessages)
    .where(eq(schema.supportMessages.ticketId, ticketId))
    .orderBy(asc(schema.supportMessages.createdAt));

  return (
    <AppShell groups={adminNav()} title="Admin: ticket" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full space-y-6">
        {/* max-w-3xl */}
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {ticket.ref} · <Badge variant="outline">{SUPPORT_KIND_LABEL[ticket.kind]}</Badge>
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{ticket.subject}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {ticket.name} &lt;{ticket.email}&gt; · opened {day(ticket.createdAt)} · <Badge variant="secondary">{ticket.status}</Badge>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SUPPORT_STATUSES.filter((s) => s !== ticket.status).map((s) => (
              <ActionButton key={s} size="sm" variant="secondary" run={setSupportStatusAction.bind(null, ticket.id, s)}>
                Mark {s}
              </ActionButton>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {messages.map((m) => (
            <Card key={m.id} className={m.author === "staff" ? "border-brand-200 bg-brand-50/40" : ""}>
              <CardHeader>
                <CardTitle className="text-sm">{m.author === "staff" ? "Support" : ticket.name}</CardTitle>
                <p className="text-xs text-muted-foreground">{day(m.createdAt)}</p>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">{m.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Reply</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={replySupportAction.bind(null, ticket.id)} submitLabel="Send reply">
              <textarea name="body" rows={6} required className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" placeholder="Write the reply. It is emailed to the customer." />
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
