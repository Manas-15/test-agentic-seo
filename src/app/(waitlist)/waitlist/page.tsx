import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homePath } from "@/lib/home-path";
import { inviteEmail } from "@/lib/waitlist";
import { PasswordlessAuth } from "@/components/passwordless-auth";

export const metadata = { title: "Get early access" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invite?: string }>;
}) {
  const current = await getCurrentUser();
  if (current) redirect(await homePath(current.id));
  const { error, invite } = await searchParams;
  // An approval link from the waitlist pre-fills the email. Any other visitor saves a spot on the waitlist.
  const approved = invite ? await inviteEmail(invite) : null;
  const inviteError = invite && !approved ? "That link is no longer valid. If you already have an account, log in. Otherwise join the waitlist again." : undefined;
  return (
    <PasswordlessAuth
      mode="signup"
      // No Google on sign-up: a waitlist cannot be skipped with it. Existing accounts log in on /login.
      google={false}
      error={error ?? inviteError}
      inviteEmail={approved ?? undefined}
    />
  );
}
