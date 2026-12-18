"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteTabs } from "@/components/app-nav";
import { cn } from "@/lib/utils";

/**
 * Tab bar for the menus that hold several pages (Content, Visibility, Prompts, Activity).
 * Shows itself only on those pages, so each page keeps its own URL and content.
 */
export function SectionTabs({ siteId }: { siteId: string }) {
  const path = usePathname();
  const groups = Object.values(siteTabs(siteId));
  const tabs = groups.find((g) => g.some((t) => path === t.href || path.startsWith(`${t.href}/`)));
  if (!tabs) return null;
  const current = tabs.filter((t) => path === t.href || path.startsWith(`${t.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav aria-label="Sections" className="mb-6 flex flex-wrap gap-1.5 border-b border-border pb-3 text-sm">
      {tabs.map((t) => {
        const active = t === current;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 transition-colors",
              active ? "bg-brand-600 text-white" : "border border-border bg-card text-foreground/80 hover:border-brand-300 hover:text-brand-700 dark:hover:border-brand-500 dark:hover:text-brand-200",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
