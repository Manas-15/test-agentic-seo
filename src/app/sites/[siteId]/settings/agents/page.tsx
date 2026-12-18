import { requireSite, requireUser } from "@/lib/auth";
import { AgentsPanel } from "@/app/account/api-tokens/agents-panel";

export const metadata = { title: "Settings: Agents" };

export default async function AgentsSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  await requireSite(siteId);
  const user = await requireUser();
  return <AgentsPanel userId={user.id} />;
}
