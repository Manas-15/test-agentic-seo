import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { accountNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { HelpContent } from "@/components/help-content";

export const metadata: Metadata = { title: "Help" };

export default async function AccountHelpPage() {
  const user = await requireUser();
  return (
    <AppShell groups={accountNav()} title="Help" footer={<UserFooter name={user.name} email={user.email} />}>
      <div className="mx-auto w-full ">
        {/* max-w-5xl */}
        <HelpContent name={user.name} email={user.email} tour={false} />
      </div>
    </AppShell>
  );
}
