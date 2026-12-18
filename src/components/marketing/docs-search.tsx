"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type DocSearchEntry = { title: string; description: string; href: string; section: string; keywords: string };

/** Search box for the docs. Filters the guides as you type; Enter opens the first match. Used on /docs and in the sidebar. */
export function DocsSearch({ entries, className, size = "md", placeholder = "Search the docs" }: { entries: DocSearchEntry[]; className?: string; size?: "sm" | "md"; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const results = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return entries
      .map((e) => {
        const title = e.title.toLowerCase();
        const hay = `${title} ${e.description} ${e.section} ${e.keywords}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return null;
        return { e, score: terms.filter((t) => title.includes(t)).length };
      })
      .filter((r): r is { e: DocSearchEntry; score: number } => r !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 7)
      .map((r) => r.e);
  }, [q, entries]);
  const open = focus && q.trim().length > 0;
  return (
    <div className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) window.location.assign(results[0].href);
          if (e.key === "Escape") setQ("");
        }}
        placeholder={placeholder}
        aria-label="Search the docs"
        className={cn(
          "w-full rounded-full border border-gray-200 bg-white pl-10 pr-4 text-gray-900 outline-none transition-shadow placeholder:text-gray-500 focus:border-brand-400 focus:ring-4 focus:ring-brand-100 dark:border-border dark:bg-card dark:text-foreground dark:focus:ring-brand-900/40",
          size === "sm" ? "h-10 text-sm" : "h-12 text-base",
        )}
      />
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-lg dark:border-border dark:bg-card">
          {results.length ? (
            <ul>
              {results.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="block px-4 py-2.5 hover:bg-brand-50 dark:hover:bg-muted">
                    <span className="block text-sm font-medium text-gray-900 dark:text-foreground">{r.title}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {r.section} · {r.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-gray-500">
              No guide matches “{q}”. <Link href="/support" className="text-brand-700 underline">Ask support</Link>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
