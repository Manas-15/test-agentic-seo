"use client";

import { useActionState } from "react";
import { CopyButton, Message, SubmitButton } from "@/components/forms";
import { Field, Input, Select } from "@/components/ui";
import { createApiTokenAction, type TokenState } from "./actions";

/** Creates a token and shows it once, with the command to connect an agent. */
export function TokenCreate({ mcpUrl }: { mcpUrl: string }) {
  const [state, formAction, pending] = useActionState<TokenState, FormData>(createApiTokenAction, null);
  const token = state?.ok ? state.token : undefined;

  return (
    <div className="space-y-4">
      <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Token name">
          <Input name="name" placeholder="Claude Code on my laptop" maxLength={80} required />
        </Field>
        <Field label="Access" help="Read only can query. Read and write can also create and change tickets.">
          <Select name="scope" defaultValue="read">
            <option value="read">Read only</option>
            <option value="write">Read and write</option>
          </Select>
        </Field>
        <div className="flex items-center gap-3">
          <SubmitButton pending={pending}>Create token</SubmitButton>
        </div>
      </form>
      {!token && <Message state={state?.ok === false ? { ok: false, message: state.message } : null} />}

      {token && (
        <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
          <div>
            <p className="text-sm font-medium">Your new token: {state?.name}</p>
            <p className="text-sm text-muted-foreground">Copy it now. It is not shown again, and only a fingerprint is kept.</p>
          </div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-background px-3 py-2 font-mono text-sm">{token}</code>
            <CopyButton text={token} label="Copy token" />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Connect Claude Code</p>
            <p className="text-sm text-muted-foreground">Run this in your terminal. Replace the token with the one above.</p>
            <div className="flex items-start gap-2">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded bg-background px-3 py-2 font-mono text-xs whitespace-pre-wrap break-all">{connectCommand(mcpUrl, token)}</pre>
              <CopyButton text={connectCommand(mcpUrl, token)} label="Copy command" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function connectCommand(mcpUrl: string, token: string) {
  return `claude mcp add --transport http agenticseo ${mcpUrl} --header "Authorization: Bearer ${token}"`;
}
