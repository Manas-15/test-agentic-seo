import { eq } from "drizzle-orm";
import { listApiTokens, MAX_TOKENS_PER_USER } from "@/lib/api-tokens";
import { listConnections } from "@/lib/oauth";
import { appUrl } from "@/lib/publishers/render";
import { SubmitButton } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { disconnectOAuthAction, revokeApiTokenAction } from "@/app/account/api-tokens/actions";
import { ConnectAgent } from "@/app/account/api-tokens/connect-agent";
import { TokenCreate } from "@/app/account/api-tokens/token-create";

const dateLabel = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "Never");

/** Agents: MCP connections and API tokens. Shown in Settings > Agents and on the account API tokens page. */
export async function AgentsPanel({ userId }: { userId: string }) {
  const [tokens, connections] = await Promise.all([listApiTokens(userId), listConnections(userId)]);
  const active = tokens.filter((t) => !t.revokedAt);
  const mcpUrl = `${appUrl()}/api/mcp`;

  return (
    <div className="mx-auto w-full space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agents</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Agents such as Claude Code connect to your sites over MCP. Sign in with OAuth from the agent, or create a token for headless
            use. A token or connection acts as you on every site you own. Revoke anything you no longer use.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Connect an agent</CardTitle>
            <CardDescription>Your coding agent works in AgenticSEO as you.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConnectAgent mcpUrl={mcpUrl} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create a token</CardTitle>
            <CardDescription>
              MCP server: <code className="font-mono text-xs">{mcpUrl}</code>. You can have up to {MAX_TOKENS_PER_USER} active tokens.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TokenCreate mcpUrl={mcpUrl} />
            <div className="mt-6 space-y-2 border-t pt-4">
              <p className="text-sm font-medium">Or sign in with OAuth</p>
              <p className="text-sm text-muted-foreground">
                Run <code className="font-mono text-xs">claude mcp add --transport http agenticseo {mcpUrl}</code>, then type <code className="font-mono text-xs">/mcp</code> in
                Claude Code and choose Authenticate. You approve access once in the browser. The agent then refreshes its own access.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Connected apps</CardTitle>
            <CardDescription>Agents that signed in with OAuth. Disconnecting stops their access at once.</CardDescription>
          </CardHeader>
          <CardContent>
            {connections.length === 0 && <p className="text-sm text-muted-foreground">No apps connected.</p>}
            {connections.length > 0 && (
              <ul className="divide-y">
                {connections.map((c) => (
                  <li key={c.clientId} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground">{c.scope.includes("mcp:write") ? "Read and write" : "Read only"} · connected {dateLabel(c.createdAt)}</div>
                    </div>
                    <form action={disconnectOAuthAction}>
                      <input type="hidden" name="clientId" value={c.clientId} />
                      <SubmitButton variant="danger" size="sm">Disconnect</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your tokens</CardTitle>
            <CardDescription>{active.length === 0 ? "No active tokens." : `${active.length} active.`}</CardDescription>
          </CardHeader>
          <CardContent>
            {tokens.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Token</TableHead>
                    <TableHead>Access</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Last used</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tokens.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.name}</TableCell>
                      <TableCell className="font-mono text-xs">{t.prefix}…</TableCell>
                      <TableCell>{t.scope === "write" ? "Read and write" : "Read only"}</TableCell>
                      <TableCell>{dateLabel(t.createdAt)}</TableCell>
                      <TableCell>{dateLabel(t.lastUsedAt)}</TableCell>
                      <TableCell>{t.revokedAt ? `Revoked ${dateLabel(t.revokedAt)}` : "Active"}</TableCell>
                      <TableCell className="text-right">
                        {!t.revokedAt && (
                          <form action={revokeApiTokenAction}>
                            <input type="hidden" name="id" value={t.id} />
                            <SubmitButton variant="danger" size="sm">Revoke</SubmitButton>
                          </form>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {tokens.length === 0 && <p className="text-sm text-muted-foreground">You have not created a token yet.</p>}
          </CardContent>
        </Card>
      </div>
  );
}
