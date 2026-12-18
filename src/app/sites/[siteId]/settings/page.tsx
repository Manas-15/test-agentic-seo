import { redirect } from "next/navigation";

/** The old single settings page. Each tab is now its own page; this sends people to the right one and keeps the messages in the link. */
export default async function SettingsIndex({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { siteId } = await params;
  const query = await searchParams;
  const qs = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  redirect(`/sites/${siteId}/settings/general${qs ? `?${qs}` : ""}`);
}
