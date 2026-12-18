import { Button, LinkButton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { inviteByToken, ROLE_LABEL } from "@/lib/members";
import { acceptInviteAction } from "./actions";

export const metadata = { title: "Join a site" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await inviteByToken(token);
  if (!invite) {
    return (
      <>
        <h1 className="mb-2 text-lg font-semibold">This invitation is not valid</h1>
        <p className="text-sm text-gray-600">It may have expired or already been used. Ask the person who invited you to send a new one.</p>
      </>
    );
  }

  const user = await getCurrentUser();
  const role = ROLE_LABEL[invite.role].toLowerCase();
  const intro = (
    <>
      <h1 className="mb-2 text-lg font-semibold">Join {invite.siteName}</h1>
      <p className="mb-5 text-sm text-gray-600">
        {invite.inviterName || "A teammate"} invited you to {invite.siteName} as {role}.
      </p>
    </>
  );

  if (!user) {
    return (
      <>
        {intro}
        <p className="mb-5 text-sm text-gray-600">Log in with {invite.email} to accept. We will email you a six-digit code.</p>
        <LinkButton href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} variant="primary" className="w-full">
          Log in to accept
        </LinkButton>
      </>
    );
  }

  if (user.email !== invite.email) {
    return (
      <>
        {intro}
        <p className="text-sm text-gray-600">
          You are signed in as {user.email}. This invitation is for {invite.email}. Log out, then log in with {invite.email} to accept.
        </p>
      </>
    );
  }

  return (
    <>
      {intro}
      <form action={acceptInviteAction.bind(null, token)}>
        <Button type="submit" className="w-full">
          Accept and open {invite.siteName}
        </Button>
      </form>
    </>
  );
}
