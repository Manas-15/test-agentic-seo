"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Briefcase, CalendarClock, ChartColumn, Database, MousePointerClick, Plug, Search, Send, ShieldCheck, SlidersHorizontal, Sparkles, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  general: SlidersHorizontal,
  members: Users,
  business: Briefcase,
  conversions: MousePointerClick,
  publishing: Send,
  integrations: Plug,
  analytics: ChartColumn,
  agents: Bot,
  "ai-prompts": Sparkles,
  services: Database,
  schedule: CalendarClock,
  qa: ShieldCheck,
};

/** Left menu for the settings pages, like the sidebar. Each tab is its own page, so the page does not need scrolling. */
export function SettingsTabs({ siteId, tabs }: { siteId: string; tabs: { slug: string; label: string; href?: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Settings sections" className="flex flex-col gap-0.5 text-sm">
      {tabs.map((t) => {
        const href = t.href ?? `/sites/${siteId}/settings/${t.slug}`;
        const active = path === href || (t.href !== undefined && path.startsWith(`${href}/`));
        return (
          <Link
            key={t.slug}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 transition-colors",
              active ? "bg-brand-100 font-semibold text-brand-800 hover:bg-brand-100 dark:bg-brand-900/60 dark:text-brand-100 dark:hover:bg-brand-900/60" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-muted",
            )}
          >
            {(() => {
              const Icon = ICONS[t.slug];
              return Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null;
            })()}
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
