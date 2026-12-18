"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  Clock,
  Loader2,
  Calendar,
  CircleHelp,
  CreditCard,
  Folder,
  Globe,
  Hourglass,
  Image as ImageIcon,
  Kanban,
  Layers,
  LayoutDashboard,
  Library,
  Lightbulb,
  LifeBuoy,
  Mail,
  Search,
  Settings,
  Sparkles,
  KeyRound,
  Trophy,
  Target,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";
import type { IconName, NavGroup } from "@/components/app-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";

const ICONS: Record<IconName, LucideIcon> = {
  home: LayoutDashboard,
  performance: TrendingUp,
  board: Kanban,
  calendar: Calendar,
  insights: Lightbulb,
  impact: Target,
  indexing: Search,
  activity: Activity,
  alerts: Bell,
  lessons: BookOpen,
  images: ImageIcon,
  usage: BarChart3,
  budgets: Wallet,
  payments: CreditCard,
  settings: Settings,
  ai: Sparkles,
  library: Library,
  support: LifeBuoy,
  newsletter: Mail,
  waitlist: Hourglass,
  accounts: Users,
  sites: Globe,
  sitesList: Folder,
  stack: Layers,
  bell: Bell,
  help: CircleHelp,
  keywords: KeyRound,
  competitors: Trophy,
};

/**
 * The app frame: a collapsible sidebar (icon rail on desktop, sheet on phones) and the page.
 * Built on the shadcn/ui Sidebar component.
 */
export type RecentItem = { href: string; label: string; /** Ticket this run worked on, shown under the label. */ detail?: string; /** Shows the same spinner as the jobs banner while running, and a clock while it waits in the queue. */ status?: string };

export function AppShell({
  groups,
  title,
  header,
  headerExtras,
  footer,
  settingsHref,
  recents,
  children,
}: {
  groups: NavGroup[];
  title?: string;
  header?: ReactNode;
  /** Shown in the top bar, just before the theme switch (for example the badge count). */
  headerExtras?: ReactNode;
  footer?: ReactNode;
  /** The site's settings page. Shows a settings icon in the top bar, next to the theme switch. */
  settingsHref?: string;
  /** A "Recents" list under the menus (hidden when the sidebar is collapsed to icons). */
  recents?: RecentItem[];
  children: ReactNode;
}) {
  const path = usePathname();
  const search = useSearchParams();
  // Only the most specific item matches, so the site Overview is not highlighted on every site page.
  const claims = groups.flatMap((g) => g.items.flatMap((i) => [i.href, ...(i.also ?? [])].map((href) => ({ href, owner: i.href }))));
  const matches = claims.filter((c) => path === c.href || path.startsWith(`${c.href}/`));
  const best = matches.sort((a, b) => b.href.length - a.href.length)[0]?.owner;
  // A run opened from Recents (?view=job) highlights only its Recents line, not a menu.
  const fromRecents = search.get("view") === "job";
  const isActive = (href: string) => !fromRecents && href === best;
  const [recentsOpen, setRecentsOpen] = useState(true);
  // Hover flyout: menus that have tabs list them beside the item. Fixed position so the sidebar's scroll area does not clip it.
  const [flyout, setFlyout] = useState<{ href: string; top: number; left: number; tabs: { label: string; href: string }[] } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setFlyout(null), 120);
  };
  const openFlyout = (el: HTMLElement, item: { href: string; tabs?: { label: string; href: string }[] }) => {
    cancelClose();
    if (!item.tabs?.length) return setFlyout(null);
    const r = el.getBoundingClientRect();
    setFlyout({ href: item.href, top: r.top, left: r.right + 4, tabs: item.tabs });
  };
  const toggleRecents = () => setRecentsOpen((open) => !open);
  const recentsBlock =
    recents && recents.length > 0 ? (
      <SidebarGroup className="group-data-[collapsible=icon]:hidden">
              <SidebarGroupLabel asChild>
                <button type="button" onClick={toggleRecents} aria-expanded={recentsOpen} className="w-full cursor-pointer justify-between hover:text-sidebar-foreground">
                  Recents
                  <ChevronDown className={`size-4 transition-transform ${recentsOpen ? "" : "-rotate-90"}`} />
                </button>
              </SidebarGroupLabel>
              {recentsOpen && <SidebarGroupContent>
                <SidebarMenu>
                  {recents.map((r) => (
                    <SidebarMenuItem key={r.href}>
                      <SidebarMenuButton asChild isActive={path === r.href.split("?")[0] && search.get("job") === new URLSearchParams(r.href.split("?")[1] ?? "").get("job")} size="sm">
                        <Link href={r.href} title={r.detail ? `${r.label}: ${r.detail}` : r.label} className={r.detail ? "h-auto py-1" : undefined}>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{r.label}</span>
                            {r.detail && <span className="truncate text-[11px] font-normal text-muted-foreground">{r.detail}</span>}
                          </span>
                          {r.status === "running" && (
                            <Loader2 className="ml-auto size-3.5 shrink-0 animate-spin text-brand-700" aria-label="Running" />
                          )}
                          {r.status === "queued" && <Clock className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-label="Waiting in the queue" />}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>}
            </SidebarGroup>
    ) : null;
  // Recents go right after the main menus, above the Help block that sits at the bottom.
  const bottomAt = groups.findIndex((g, gi) => gi > 0 && !g.label);
  return (
    <TooltipProvider>
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="px-2 py-1.5">
            <Logo href="/sites" className="text-base group-data-[collapsible=icon]:hidden" markClassName="size-6" />
          </div>
          {header}
        </SidebarHeader>
        <SidebarContent>
          {groups.map((g, gi) => (
            <Fragment key={`${gi}-${g.label}`}>
            {gi === bottomAt ? recentsBlock : null}
            <SidebarGroup className={gi > 0 && !g.label ? "mx-2 mt-auto border-t border-sidebar-border px-0 pt-3 pb-1" : undefined}>
              {g.label ? <SidebarGroupLabel>{g.label}</SidebarGroupLabel> : null}
              <SidebarGroupContent>
                <SidebarMenu>
                  {g.items.map((item) => {
                    const Icon = ICONS[item.icon];
                    return (
                      <SidebarMenuItem key={item.href} onMouseEnter={(e) => openFlyout(e.currentTarget, item)} onMouseLeave={scheduleClose} onFocus={(e) => openFlyout(e.currentTarget, item)} onBlur={scheduleClose}>
                        <SidebarMenuButton asChild isActive={isActive(item.href)} tooltip={item.tabs?.length ? undefined : item.label}>
                          <Link href={item.href}>
                            <Icon />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                        {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
                        {item.dot ? (
                          <SidebarMenuBadge aria-label="Something needs attention">
                            <span className="size-2 rounded-full bg-red-500" />
                          </SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            </Fragment>
          ))}
          {bottomAt === -1 ? recentsBlock : null}
        </SidebarContent>
        {flyout && (
          <div
            role="menu"
            style={{ top: flyout.top, left: flyout.left }}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            className="fixed z-50 min-w-48 rounded-lg border border-sidebar-border bg-popover p-1 text-popover-foreground shadow-md"
          >
            {flyout.tabs.map((t) => {
              const on = path === t.href || path.startsWith(`${t.href}/`);
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  role="menuitem"
                  onClick={() => setFlyout(null)}
                  className={`block rounded-md px-3 py-1.5 text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${on ? "bg-sidebar-accent font-medium" : ""}`}
                >
                  {t.label}
                </Link>
              );
            })}
          </div>
        )}
        {footer ? <SidebarFooter>{footer}</SidebarFooter> : null}
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-4">
          <SidebarTrigger className="-ml-1" />
          <span className="truncate text-sm font-medium text-gray-900">{title}</span>
          <div className="ml-auto flex items-center gap-1">
            {headerExtras}
            {settingsHref && (
              <Button asChild variant="ghost" size="icon" aria-label="Settings">
                <Link href={settingsHref}>
                  <Settings className="size-4" />
                </Link>
              </Button>
            )}
            <ModeToggle />
          </div>
        </header>
        <div className="min-w-0 flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
    </TooltipProvider>
  );
}
