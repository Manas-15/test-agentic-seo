"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Check, ChevronDown, Code2, Copy, Terminal } from "lucide-react";
import { ChatGptMark, ClaudeMark } from "@/components/marketing/ai-marks";

type Item = { title: string; icon: ReactNode; onClick?: () => void; href?: string; divider?: boolean };

/** Adds the MCP server to a client. Shown only when mcpUrl is given. */
export function CopyPage({ markdown, pageUrl, subject, mcpUrl, mcpName = "agenticseo" }: { markdown: string; pageUrl: string; subject: string; mcpUrl?: string; mcpName?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const copy = useCallback(async () => {
    if (await copyText(markdown)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
    setOpen(false);
  }, [markdown]);

  const copyMcp = useCallback(async () => {
    if (!mcpUrl) return;
    if (await copyText(`claude mcp add --transport http ${mcpName} ${mcpUrl}`)) {
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 2000);
    }
    setOpen(false);
  }, [mcpUrl, mcpName]);

  const prompt = `Read ${pageUrl} so I can ask questions about ${subject}.`;
  const mcpItems: Item[] = mcpUrl
    ? [
        { title: copiedMcp ? "Copied" : "Copy MCP install command", icon: <Terminal className="size-4" />, onClick: copyMcp, divider: true },
        { title: "Connect to Cursor", icon: <Box className="size-4" />, href: `cursor://anysphere.cursor-deeplink/mcp/install?name=${mcpName}&config=${encodeBase64(JSON.stringify({ url: mcpUrl }))}` },
        { title: "Connect to VS Code", icon: <Code2 className="size-4" />, href: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: mcpName, type: "http", url: mcpUrl }))}` },
      ]
    : [];
  const items: Item[] = [
    { title: copied ? "Copied" : "Copy page", icon: copied ? <Check className="size-4" /> : <Copy className="size-4" />, onClick: copy },
    { title: "Open in ChatGPT", icon: <ChatGptMark className="size-4" />, href: `https://chatgpt.com/?hints=search&q=${encodeURIComponent(prompt)}` },
    { title: "Open in Claude", icon: <ClaudeMark className="size-4" />, href: `https://claude.ai/new?q=${encodeURIComponent(prompt)}` },
    ...mcpItems,
  ];

  return (
    <div ref={rootRef} className="relative shrink-0">
      <div className="inline-flex rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 shadow-sm dark:border-border dark:bg-card dark:text-foreground">
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-2 rounded-l-lg px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-accent"
        >
          {copied ? <Check className="h-4 w-4 text-brand-700" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy page"}
        </button>
        <button
          type="button"
          aria-label="More copy options"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center rounded-r-lg border-l border-gray-200 px-2 hover:bg-gray-50 dark:border-border dark:hover:bg-accent"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg dark:border-border dark:bg-card">
          {items.map((item) => {
            const body = (
              <>
                <span className="flex w-5 shrink-0 items-center justify-center text-gray-600 dark:text-foreground/80">{item.icon}</span>
                <span className="whitespace-nowrap">
                  {item.title}
                  {item.href && <span aria-hidden="true"> ↗</span>}
                </span>
              </>
            );
            const cls = "flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent";
            const row = item.href ? (
              <a key={item.title} role="menuitem" href={item.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className={cls}>
                {body}
              </a>
            ) : (
              <button key={item.title} type="button" role="menuitem" onClick={item.onClick} className={cls}>
                {body}
              </button>
            );
            return item.divider ? [<div key={`${item.title}-divider`} role="separator" className="my-1.5 border-t border-gray-200 dark:border-border" />, row] : row;
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Copies text to the clipboard. navigator.clipboard only exists on secure origins (https or localhost),
 * so on a plain http address (such as a LAN IP) it falls back to the older copy command.
 */
async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied: try the fallback below.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/** Base64 for a JSON string, for deep links that carry their config in the URL. */
function encodeBase64(text: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}
