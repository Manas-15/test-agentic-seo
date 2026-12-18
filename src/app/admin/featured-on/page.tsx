import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { listAllBadges } from "@/lib/featured/store";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { PageHeader } from "../admin-ui";
import { FeaturedLogos, type LogoRow } from "./featured-logos";

export const metadata: Metadata = { title: "Admin: featured on" };

export default async function AdminFeaturedOnPage() {
  const user = await requireAdmin();
  const rows = await listAllBadges();
  const logos: LogoRow[] = rows.map((r) => ({ id: r.id, name: r.name, href: r.href, imgSrc: r.imgSrc, rel: r.rel, width: r.width, height: r.height, position: r.position, active: r.active }));

  return (
    <AppShell groups={adminNav()} title="Admin: featured on" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader title="Featured Logos" description="Logos from directories and sites that feature AgenticSEO. Shown ones appear above the footer of the marketing site, in order." />
        <FeaturedLogos logos={logos} />
      </div>
    </AppShell>
  );
}
