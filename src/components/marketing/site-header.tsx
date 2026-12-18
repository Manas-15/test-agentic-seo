"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpenIcon, BotIcon, CodeIcon, FileTextIcon, FlaskConicalIcon, InfoIcon, LayoutGridIcon, LifeBuoyIcon, MenuIcon,
  ArrowUpRight, EyeIcon, ListTodoIcon, MessageCircleQuestionIcon, NewspaperIcon, RouteIcon, ScaleIcon, ScanSearchIcon, SparklesIcon, type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { SiteSearch, type SearchEntry } from "@/components/marketing/site-search";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { NavigationMenu, NavigationMenuContent, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger } from "@/components/ui/navigation-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type NavLink = { href: string; label: string; desc: string; icon: LucideIcon };
export type NavItem = { label: string; href: string } | { label: string; groups: NavLink[]; wide?: boolean };

export const NAV: NavItem[] = [
  { label: "Services", href: "/services" },
  { label: "How it works", href: "/#how" },
  {
    label: "Free tools",
    wide: true,
    groups: [
      { href: "/tools", label: "All free tools", desc: "Every free tool, in one place", icon: LayoutGridIcon },
      { href: "/tools/ai-crawler-check", label: "AI crawler checker", desc: "See which AI bots can read your site", icon: BotIcon },
      { href: "/tools/ai-visibility-report", label: "AI visibility report", desc: "See how ready your site is for AI search", icon: EyeIcon },
      { href: "/tools/page-checker", label: "Page checker", desc: "Score a page for AI citations", icon: ScanSearchIcon },
      { href: "/tools/buyer-questions", label: "Buyer question finder", desc: "What buyers ask AI about you", icon: MessageCircleQuestionIcon },
      { href: "/tools/llms-txt", label: "llms.txt generator", desc: "Guide AI models to your best pages", icon: FileTextIcon },
      { href: "/tools/schema", label: "Schema generator", desc: "Structured data, ready to paste", icon: CodeIcon },
      { href: "/tools/test-kit", label: "AI visibility test kit", desc: "Prompts to test your brand yourself", icon: FlaskConicalIcon },
    ],
  },
  {
    label: "Compare",
    groups: [
      { href: "/alternatives", label: "All alternatives", desc: "How we compare to AI visibility tools", icon: ScaleIcon },
      { href: "/alternatives/profound", label: "Profound alternatives", desc: "Profound vs AgenticSEO", icon: ScaleIcon },
      { href: "/alternatives/otterly", label: "Otterly alternatives", desc: "Otterly vs AgenticSEO", icon: ScaleIcon },
      { href: "/alternatives/peec-ai", label: "Peec AI alternatives", desc: "Peec AI vs AgenticSEO", icon: ScaleIcon },
    ],
  },
  {
    label: "Resources",
    groups: [
      { href: "/docs", label: "Docs", desc: "How-to guides and reference", icon: BookOpenIcon },
      { href: "/blog", label: "Blog", desc: "Articles on getting cited by AI", icon: NewspaperIcon },
      { href: "/changelog", label: "Changelog", desc: "The latest releases and improvements", icon: SparklesIcon },
      { href: "/journey", label: "Journey", desc: "Why we built it, in our own words", icon: RouteIcon },
      { href: "/roadmap", label: "Roadmap", desc: "What we are building next", icon: ListTodoIcon },
      { href: "/about", label: "About", desc: "Who is behind AgenticSEO", icon: InfoIcon },
      { href: "/support", label: "Support", desc: "Talk to a human", icon: LifeBuoyIcon },
    ],
  },
  { label: "Pricing", href: "/pricing" },
];

const isGroup = (n: NavItem): n is Extract<NavItem, { groups: NavLink[] }> => "groups" in n;

const triggerCls = "whitespace-nowrap bg-transparent px-3 text-sm font-normal text-gray-600 hover:bg-primary/10 hover:text-primary dark:text-foreground/80! dark:hover:text-primary!";

/** Marketing header. CTA buttons keep the brand brand-600. */
export function SiteHeader({ signedIn, entries = [] }: { signedIn: boolean; entries?: SearchEntry[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => !href.startsWith("/#") && path.startsWith(href);
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-white/85 backdrop-blur dark:border-border dark:bg-background/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4">
        <Logo
          onClick={(e) => {
            // Already on the home page: Link would not scroll, so scroll to the top ourselves.
            if (path === "/") {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
        />
        <NavigationMenu viewport={false} className="hidden md:flex" aria-label="Main">
          <NavigationMenuList className="gap-1">
            {NAV.map((n) =>
              isGroup(n) ? (
                <NavigationMenuItem key={n.label}>
                  <NavigationMenuTrigger className={cn(triggerCls, n.groups.some((g) => active(g.href)) && "font-medium text-gray-900 dark:text-foreground!")}>
                    {n.label}
                  </NavigationMenuTrigger>
                  <NavigationMenuContent className="p-2">
                    <ul className={cn("grid gap-1", n.wide ? "w-[520px] grid-cols-2" : "w-[300px]")}>
                      {n.groups.map((g) => (
                        <li key={g.href}>
                          <NavigationMenuLink asChild>
                            <Link href={g.href} className="flex-row items-start gap-3 p-2.5">
                              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                                <g.icon className="size-4" aria-hidden />
                              </span>
                              <span className="flex flex-col">
                                <span className="text-sm font-medium text-gray-900 dark:text-foreground">{g.label}</span>
                                <span className="text-xs font-normal text-gray-500 dark:text-muted-foreground">{g.desc}</span>
                              </span>
                            </Link>
                          </NavigationMenuLink>
                        </li>
                      ))}
                    </ul>
                  </NavigationMenuContent>
                </NavigationMenuItem>
              ) : (
                <NavigationMenuItem key={n.href}>
                  <NavigationMenuLink asChild>
                    <Link href={n.href} className={cn(triggerCls, "inline-flex h-9 items-center whitespace-nowrap", active(n.href) && "font-medium text-gray-900 dark:text-foreground!")}>
                      {n.label}
                    </Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              ),
            )}
          </NavigationMenuList>
        </NavigationMenu>
        <SiteSearch entries={entries} />
        <div className="hidden items-center gap-2 md:flex">
          <ModeToggle />
          {signedIn ? (
            <Button asChild size="lg" className="bg-brand-600 px-4 text-white hover:bg-brand-700 dark:bg-brand-300 dark:text-brand-900 dark:hover:bg-brand-200">
              <Link href="/sites">Open dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="lg">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild size="lg" className="bg-brand-600 px-4 text-white hover:bg-brand-700 dark:bg-brand-300 dark:text-brand-900 dark:hover:bg-brand-200">
                <Link href="/waitlist">Join the waitlist<ArrowUpRight className="size-4" aria-hidden /></Link>
              </Button>
            </>
          )}
        </div>
        <ModeToggle className="md:hidden" />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-72 overflow-y-auto">
            <SheetHeader>
              <SheetTitle>
                <Logo href={null} />
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1 px-4" aria-label="Mobile">
              {NAV.map((n) =>
                isGroup(n) ? (
                  <div key={n.label} className="mt-3 flex flex-col gap-0.5">
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">{n.label}</p>
                    {n.groups.map((g) => (
                      <Link key={g.href} href={g.href} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-foreground/80 dark:hover:bg-muted">
                        <g.icon className="size-4 text-brand-600 dark:text-brand-300" aria-hidden />
                        {g.label}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-md px-2 py-2 text-gray-700 hover:bg-gray-100 dark:text-foreground/80 dark:hover:bg-muted">
                    {n.label}
                  </Link>
                ),
              )}
              <div className="mt-4 flex flex-col gap-2">
                {!signedIn && (
                  <Button asChild variant="outline" size="lg">
                    <Link href="/login">Log in</Link>
                  </Button>
                )}
                <Button asChild size="lg" className="bg-brand-600 text-white hover:bg-brand-700 dark:bg-brand-300 dark:text-brand-900 dark:hover:bg-brand-200">
                  <Link href={signedIn ? "/sites" : "/waitlist"}>
                    {signedIn ? "Open dashboard" : "Join the waitlist"}
                    {!signedIn && <ArrowUpRight className="size-4" aria-hidden />}
                  </Link>
                </Button>
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
