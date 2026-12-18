"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = ["Claude Code", "Cursor", "Codex", "Other"] as const;
type Tab = (typeof TABS)[number];

function steps(tab: Tab, mcpUrl: string): { intro: string; command: string; after?: string } {
  switch (tab) {
    case "Claude Code":
      return {
        intro: "Run this in your terminal, then type /mcp in Claude Code and choose Authenticate.",
        command: `claude mcp add --transport http agenticseo ${mcpUrl}`,
      };
    case "Cursor":
      return {
        intro: "Add this to ~/.cursor/mcp.json (or .cursor/mcp.json in a project), then restart Cursor and sign in when prompted.",
        command: JSON.stringify({ mcpServers: { agenticseo: { url: mcpUrl } } }, null, 2),
      };
    case "Codex":
      return {
        intro: "Run this in your terminal, then start Codex and sign in when prompted.",
        command: `codex mcp add agenticseo --url ${mcpUrl}`,
      };
    case "Other":
      return {
        intro: "Point any MCP client that supports HTTP servers at this URL. Sign in with OAuth when the client asks, or send a personal API token as a Bearer header.",
        command: mcpUrl,
      };
  }
}

export function ConnectAgent({ mcpUrl }: { mcpUrl: string }) {
  const [tab, setTab] = useState<Tab>("Claude Code");
  const [copied, setCopied] = useState(false);
  const { intro, command } = steps(tab, mcpUrl);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setCopied(false);
            }}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              tab === t ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{intro}</p>
      <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/40 p-3">
        <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed">{command}</pre>
        <button
          type="button"
          onClick={copy}
          className="flex shrink-0 items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          {copied ? <CheckIcon className="size-4" aria-hidden /> : <CopyIcon className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
