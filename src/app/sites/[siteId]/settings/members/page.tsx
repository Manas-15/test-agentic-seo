import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { listMembers, ROLE_LABEL } from "@/lib/members";
import { fmtDate } from "@/lib/date-format";
import { ActionButton } from "@/components/forms";
import { Badge, Card } from "@/components/ui";
import { InviteMemberDialog } from "./invite-member-dialog";
import { RoleSelect } from "./role-select";
import { removeMemberAction, resendInviteAction } from "./actions";

export const metadata = { title: "Settings: Members" };

export default async function MembersSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { user, site, role } = await requireSite(siteId);
  const canManage = role === "owner" || role === "admin";
  const db = await getDb();
  const [owner] = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(eq(schema.users.id, site.ownerId))
    .limit(1);
  const members = await listMembers(siteId);
  const count = members.length + 1;

  if (!canManage) {
    return (
      <Card title="Members">
        <p className="text-sm text-gray-600">You do not have permission to view or manage members of this site. Ask the site owner or an admin.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title={
          <span>
            Members <span className="ml-1 text-muted-foreground">{count}</span>
          </span>
        }
        actions={canManage && <InviteMemberDialog siteId={siteId} siteName={site.name} />}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Joined</th>
                <th className="py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {owner && (
                <tr className="border-b border-gray-100">
                  <td className="py-3 pr-4">
                    <div className="font-medium">
                      {owner.name || owner.email}
                      {owner.id === user.id && <span className="ml-1.5 text-xs font-normal text-gray-500">you</span>}
                    </div>
                    {owner.name && <div className="text-xs text-gray-500">{owner.email}</div>}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge color="indigo">Owner</Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge color="blue">Active</Badge>
                  </td>
                  <td className="py-3 pr-4 text-gray-600">{fmtDate(owner.createdAt)}</td>
                  <td />
                </tr>
              )}
              {members.map((m) => {
                const joined = m.joinedAt !== null;
                return (
                  <tr key={m.id} className="border-b border-gray-100">
                    <td className="py-3 pr-4">
                      <div className="font-medium">
                        {m.name || m.email}
                        {m.userId === user.id && <span className="ml-1.5 text-xs font-normal text-gray-500">you</span>}
                      </div>
                      {m.name && <div className="text-xs text-gray-500">{m.email}</div>}
                    </td>
                    <td className="py-3 pr-4">
                      {canManage ? <RoleSelect siteId={siteId} memberId={m.id} role={m.role} /> : <span>{ROLE_LABEL[m.role]}</span>}
                    </td>
                    <td className="py-3 pr-4">
                      {joined ? (
                        <Badge color="blue">Active</Badge>
                      ) : (
                        <Badge color="gray">Invited{m.inviteExpiresAt ? ` · expires ${fmtDate(m.inviteExpiresAt)}` : ""}</Badge>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-gray-600">{fmtDate(joined ? m.joinedAt : m.createdAt)}</td>
                    <td className="py-3 text-right">
                      {canManage && (
                        <div className="flex justify-end gap-2">
                          {!joined && <ActionButton run={resendInviteAction.bind(null, siteId, m.id)}>Resend</ActionButton>}
                          <ActionButton
                            variant="danger"
                            run={removeMemberAction.bind(null, siteId, m.id)}
                            confirm={joined ? `Remove ${m.email} from ${site.name}? They lose access right away.` : `Cancel the invitation to ${m.email}?`}
                          >
                            {joined ? "Remove" : "Cancel invite"}
                          </ActionButton>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {members.length === 0 && <p className="mt-4 text-sm text-gray-500">No teammates yet. Invite someone to work on {site.name} with you.</p>}
      </Card>
    </div>
  );
}
