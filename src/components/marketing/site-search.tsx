"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookOpen,
  CornerDownLeft,
  Globe,
  LifeBuoy,
  type LucideIcon,
  Scale,
  Search,
  Sparkles,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** `keywords` (a post's keyword and tags) are matched but not shown. */
export type SearchEntry = { title: string; description: string; href: string; group: string; keywords?: string };

const ALL = "All";

/** Icon for each source. A group without an entry here gets the globe. */
const GROUP_ICONS: Record<string, LucideIcon> = {
  [ALL]: Sparkles,
  Product: Globe,
  Docs: LifeBuoy,
  Blog: BookOpen,
  Compare: ArrowLeftRight,
  Legal: Scale,
};
const iconFor = (group: string) => GROUP_ICONS[group] ?? Globe;

/** "Docs, Blog and Legal" */
const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The path shown under a result, without the leading slash: "docs/setup/first-site". */
const shortPath = (href: string) => href.replace(/^\/#?/, "").replace(/^#/, "") || "home";

function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-background px-1 font-sans text-[10px] font-medium text-muted-foreground",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/**
 * Search box for the public site. Ctrl+K (or Cmd+K) opens it from any page. Type to filter, pick a source on the
 * left (Tab switches source), use the arrow keys, and press Enter to open a result (Ctrl+Enter opens it in a new tab).
 * Esc closes it.
 */
export function SiteSearch({ entries }: { entries: SearchEntry[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [source, setSource] = useState(ALL);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Sources in the order they first appear in the index. */
  const groups = useMemo(() => [...new Set(entries.map((e) => e.group))], [entries]);
  const sources = useMemo(() => [ALL, ...groups], [groups]);

  /** Every entry that matches the query, across all sources. A title match ranks above a match elsewhere. */
  const matches = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return entries;
    return entries
      .filter((e) => {
        const hay = `${e.title} ${e.description} ${e.group} ${e.keywords ?? ""}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .sort((a, b) => Number(b.title.toLowerCase().includes(terms[0])) - Number(a.title.toLowerCase().includes(terms[0])));
  }, [q, entries]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { [ALL]: matches.length };
    for (const g of groups) c[g] = 0;
    for (const m of matches) c[m.group] += 1;
    return c;
  }, [matches, groups]);

  const results = useMemo(() => (source === ALL ? matches : matches.filter((m) => m.group === source)), [matches, source]);

  // Keep the highlighted row in view while moving with the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector(`#site-search-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const reset = () => {
    setQ("");
    setSource(ALL);
    setActive(0);
  };

  const go = (href: string, newTab = false) => {
    if (newTab) {
      window.open(href, "_blank", "noopener");
      return;
    }
    setOpen(false);
    reset();
    router.push(href);
  };

  const switchSource = (step: 1 | -1) => {
    const i = sources.indexOf(source);
    setSource(sources[(i + step + sources.length) % sources.length]);
    setActive(0);
  };

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Tab") {
      e.preventDefault();
      switchSource(e.shiftKey ? -1 : 1);
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active].href, e.ctrlKey || e.metaKey);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search the site"
        className="group flex items-center gap-2 rounded-md border border-gray-200 px-2.5 py-1.5 text-sm text-gray-600 transition-colors dark:text-foreground/80! hover:border-primary/30! hover:bg-primary/10 hover:text-primary! dark:hover:text-primary!"
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden rounded border border-gray-200 px-1 font-sans text-[10px] text-gray-500 transition-colors group-hover:border-primary/30! group-hover:text-primary! lg:inline">Ctrl K</kbd>
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent
          showCloseButton={false}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="top-[10%] flex translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <DialogTitle className="sr-only">Search the site</DialogTitle>

          {/* Query */}
          <div className="flex items-center gap-3 border-b border-border px-5">
            <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onInputKey}
              placeholder="Search docs, blog, pricing and comparisons"
              className="h-14 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
              aria-label="Search query"
              role="combobox"
              aria-expanded="true"
              aria-controls="site-search-results"
              aria-activedescendant={results[active] ? `site-search-${active}` : undefined}
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setActive(0);
                  inputRef.current?.focus();
                }}
                className="shrink-0 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                Clear
              </button>
            )}
            <Kbd className="shrink-0">Esc</Kbd>
          </div>

          <div className="flex min-h-0 min-w-0 flex-col sm:h-[26rem] sm:flex-row">
            {/* Sources */}
            <div className="shrink-0 border-b border-border bg-muted/40 p-2 sm:w-52 sm:border-b-0 sm:border-r">
              <div className="flex gap-1 overflow-x-auto sm:flex-col" role="tablist" aria-label="Source">
                {sources.map((s) => {
                  const Icon = iconFor(s);
                  const selected = s === source;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setSource(s);
                        setActive(0);
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                        selected
                          ? "border-border bg-background text-foreground shadow-sm"
                          : "border-transparent text-muted-foreground hover:bg-background/60 hover:text-foreground",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", selected && s !== ALL ? "text-primary" : "text-muted-foreground")} aria-hidden />
                      <span className="flex-1 text-left">{s}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{counts[s] ?? 0}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 hidden px-3 text-xs text-muted-foreground sm:block">Tab switches source</p>
            </div>

            {/* Results */}
            <ul id="site-search-results" ref={listRef} role="listbox" className="max-h-[60vh] min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2 sm:max-h-none">
              {results.length === 0 ? (
                <li className="px-3 py-12 text-center text-sm text-muted-foreground">
                  {q ? <>No pages match “{q}”{source !== ALL && <> in {source}</>}.</> : "No pages here yet."}
                </li>
              ) : (
                results.map((r, i) => {
                  const Icon = iconFor(r.group);
                  const isActive = i === active;
                  return (
                    <li key={r.href} id={`site-search-${i}`} role="option" aria-selected={isActive}>
                      <a
                        href={r.href}
                        onMouseMove={() => setActive(i)}
                        onClick={(e) => {
                          // Let the browser handle Ctrl/Cmd/Shift/middle click (new tab or window).
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          go(r.href);
                        }}
                        className={cn("flex items-start gap-3.5 rounded-lg px-3 py-3 transition-colors", isActive && "bg-muted")}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors",
                            isActive ? "border-border bg-background text-primary" : "border-transparent bg-muted text-muted-foreground",
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold text-foreground">{r.title}</span>
                          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{r.description}</span>
                          <span className="mt-1 block truncate text-xs font-medium text-muted-foreground/80">
                            {r.group} · {shortPath(r.href)}
                          </span>
                        </span>
                        <CornerDownLeft className={cn("mt-1 size-4 shrink-0 text-muted-foreground", !isActive && "invisible")} aria-hidden />
                      </a>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Key hints */}
          <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/40 px-5 py-3 text-xs text-muted-foreground">
            <div className="hidden items-center gap-4 sm:flex">
              <span className="flex items-center gap-1.5">
                <Kbd>
                  <ArrowUp className="size-3" aria-label="Up" />
                </Kbd>
                <Kbd>
                  <ArrowDown className="size-3" aria-label="Down" />
                </Kbd>
                move
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>
                  <CornerDownLeft className="size-3" aria-label="Enter" />
                </Kbd>
                open
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>Ctrl</Kbd>
                <Kbd>
                  <CornerDownLeft className="size-3" aria-label="Enter" />
                </Kbd>
                new tab
              </span>
            </div>
            <span className="ml-auto truncate">
              {entries.length.toLocaleString()} pages across {listNames(groups)}
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
