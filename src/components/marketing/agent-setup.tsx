"use client";

import { useState } from "react";
import { ArrowUpRight, CheckIcon, CopyIcon } from "lucide-react";

export function AgentSetup({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const encoded = encodeURIComponent(prompt);
  const openIn = [
    { label: "Claude Code", href: `claude-cli://open?q=${encoded}`, external: true },
    { label: "Cursor", href: `cursor://anysphere.cursor-deeplink/prompt?text=${encoded}`, external: true },
    { label: "Claude", href: `https://claude.ai/new?q=${encoded}`, external: true },
    { label: "ChatGPT", href: `https://chatgpt.com/?q=${encoded}`, external: true },
  ];

  return (
    <div className="relative z-10 px-5 mt-3 mb-10 w-full max-w-4xl text-center">
      <p className="text-sm font-medium text-gray-700">Or have your agent set it up</p>
      <div className="mt-3 flex items-stretch overflow-hidden rounded-lg border border-gray-200 bg-white text-left shadow-sm">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap px-4 py-3 font-mono text-[13px] leading-relaxed text-gray-800">{prompt}</code>
        <button
          type="button"
          onClick={copy}
          className="flex shrink-0 items-center gap-1.5 border-l border-gray-200 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          {copied ? <CheckIcon className="size-4" aria-hidden /> : <CopyIcon className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>Open in</span>
        {openIn.map((o) => (
          <a
            key={o.label}
            href={o.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 underline decoration-dotted underline-offset-4 hover:text-gray-800"
          >
            {o.label}
            <ArrowUpRight className="size-3" aria-hidden />
          </a>
        ))}
      </div>
    </div>
  );
}
