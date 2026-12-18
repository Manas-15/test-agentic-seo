import { redirect } from "next/navigation";

/** Analytics now lives on the Integrations page, next to Search Console. */
export default async function AnalyticsSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  redirect(`/sites/${siteId}/settings/integrations`);
}
