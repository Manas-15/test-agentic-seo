import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { OAuthError, validateAuthorizeRequest } from "@/lib/oauth";
import { Button } from "@/components/ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AUTHORIZE_FIELDS, authorizeQuery } from "./params";
import { decideAuthorizeAction } from "./actions";

export const metadata: Metadata = { title: "Allow access" };

// The consent screen an agent sends the person to. Signed-out people log in first, then come back here.
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const query = authorizeQuery(params);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`);

  let req: Awaited<ReturnType<typeof validateAuthorizeRequest>>;
  try {
    req = await validateAuthorizeRequest(params);
  } catch (err) {
    if (!(err instanceof OAuthError)) throw err;
    return (
      <Shell>
        <CardHeader>
          <CardTitle>Cannot connect</CardTitle>
          <CardDescription>{err.message}</CardDescription>
        </CardHeader>
      </Shell>
    );
  }

  const reads = req.access === "write" ? "Read your sites, articles and tickets, and create or change tickets." : "Read your sites, articles and tickets. It cannot change anything.";
  return (
    <Shell>
      <CardHeader>
        <CardTitle>Allow {req.client.name} to use agenticseo?</CardTitle>
        <CardDescription>Signed in as {user.email}.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">{reads}</p>
        <p className="text-xs text-muted-foreground">It will not see other accounts, and you can disconnect it any time in Account &gt; API tokens.</p>
        <form action={decideAuthorizeAction} className="flex justify-end gap-3">
          {AUTHORIZE_FIELDS.map((k) => (params[k] ? <input key={k} type="hidden" name={k} value={params[k]} /> : null))}
          <Button type="submit" name="decision" value="deny" variant="secondary">
            Deny
          </Button>
          <Button type="submit" name="decision" value="allow">
            Allow
          </Button>
        </form>
      </CardContent>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center p-6">
      <Card className="w-full">{children}</Card>
    </main>
  );
}
