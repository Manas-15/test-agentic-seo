import { requireSite } from "@/lib/auth";
import { HelpContent } from "@/components/help-content";

export const metadata = { title: "Help" };

export default async function HelpPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { user } = await requireSite(siteId);
  return <HelpContent name={user.name} email={user.email} tour />;
}
