import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { siteAccess } from "@/lib/members";
import { Logo } from "@/components/logo";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your first site" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const db = await getDb();
  const [existing] = await db.select({ id: schema.sites.id }).from(schema.sites).where(siteAccess(user.id)).limit(1);
  if (existing) redirect("/sites");
  return (
    <main className="flex min-h-full flex-1 flex-col items-center bg-gray-50 px-4 py-10">
      <div className="mb-8">
        <Logo />
      </div>
      <OnboardingForm />
      <p className="mt-6 text-xs text-muted-foreground">Takes about 2 minutes. You can change everything later in Settings.</p>
    </main>
  );
}
