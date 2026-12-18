import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { updateProfileAction } from "@/app/actions";
import { AppShell } from "@/components/app-shell";
import { accountNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { ActionForm } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { initials } from "@/lib/initials";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <AppShell groups={accountNav()} title="Profile" footer={<UserFooter name={user.name} email={user.email} />}>
      <div className="mx-auto w-full space-y-6">
        {/* max-w-3xl */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your name. Your sites are on their own page.</p>
        </div>

        <Card>
          <CardContent className="flex items-center gap-4">
            <Avatar className="size-16">
              <AvatarFallback className="bg-brand-600 text-lg text-white">{initials(user.name, user.email)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold">{user.name || "No name yet"}</div>
              <div className="truncate text-sm text-muted-foreground">{user.email}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Personal information</CardTitle>
            <CardDescription>This name is shown in the sidebar and on review notes.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={updateProfileAction} submitLabel="Save">
              <Field label="Name">
                <Input name="name" defaultValue={user.name} required maxLength={80} />
              </Field>
              <Field label="Email" help="Email changes are not available yet.">
                <Input value={user.email} disabled readOnly />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>

      </div>
    </AppShell>
  );
}
