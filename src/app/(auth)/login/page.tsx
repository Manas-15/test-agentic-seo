import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homePath } from "@/lib/home-path";
import { safeNext } from "@/lib/safe-next";
import { googleClientId, googleSignInEnabled } from "@/lib/google-signin";
import { PasswordlessAuth } from "@/components/passwordless-auth";

export const metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next: nextParam } = await searchParams;
  const next = safeNext(nextParam);
  const current = await getCurrentUser();
  if (current) redirect(next ?? (await homePath(current.id)));
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Log in</h1>
      <PasswordlessAuth
        mode="login"
        google={googleSignInEnabled()}
        googleClientId={googleClientId()}
        error={error}
        next={next ?? undefined}
      />
    </>
  );
}
