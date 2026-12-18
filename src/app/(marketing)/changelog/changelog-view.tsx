"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { CopyPage } from "@/components/marketing/copy-page";
import { SummarizeWithAi } from "@/components/marketing/summarize-with-ai";
import { fmtDate } from "@/lib/date-format";
import { linkTerms } from "@/lib/interlinks";

export type Entry = { text: string };
export type Group = { name: string; entries: Entry[] };
export type Release = { version: string; date: string; groups: Group[] };

// Turns [label](/path) into a link and ![alt](/path) into a screenshot; everything else stays plain text.
function renderText(source: string): ReactNode[] {
  const text = linkTerms(source);
  return text.split(/(!?\[[^\]]*\]\([^)\s]+\))/g).map((part, i) => {
    const img = part.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img) {
      return (
        <span key={i} className="mt-3 block overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
          {/* eslint-disable-next-line @next/next/no-img-element -- screenshot sizes are not known ahead of time */}
          <img src={img[2]} alt={img[1]} loading="lazy" className="block h-auto w-full" />
        </span>
      );
    }
    const m = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    return m ? (
      <Link key={i} href={m[2]} className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800">
        {m[1]}
      </Link>
    ) : (
      part
    );
  });
}

function formatDay(iso: string) {
  return fmtDate(iso);
}

function monthLabel(iso: string) {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

// Label shown for a release, as in Mintlify's <Update label="March 2025" description="v0.0.10">.
function releaseLabel(r: Release) {
  return r.version === "Unreleased" ? "Coming up" : formatDay(r.date) || `Version ${r.version}`;
}

const anchorOf = (r: Release) => `v-${r.version}`;

// ---- Page -------------------------------------------------------------------------------------

export function ChangelogView({ releases, markdown, pageUrl }: { releases: Release[]; markdown: string; pageUrl: string }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const allTags = useMemo(() => {
    const seen: string[] = [];
    for (const r of releases) for (const g of r.groups) if (!seen.includes(g.name)) seen.push(g.name);
    return seen;
  }, [releases]);

  // Selected tags live in the URL (?tags=Added,Fixed) so a filtered view can be shared.
  const selected = useMemo(() => {
    const raw = searchParams.get("tags") ?? "";
    const wanted = raw.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    return allTags.filter((t) => wanted.includes(t.toLowerCase()));
  }, [searchParams, allTags]);

  const setSelected = useCallback(
    (next: string[]) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next.length) params.set("tags", next.join(","));
      else params.delete("tags");
      const qs = params.toString().replace(/%2C/g, ",");
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
      // replaceState is picked up by useSearchParams in Next, so the view re-renders.
    },
    [searchParams, pathname],
  );

  const toggle = (tag: string) => setSelected(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);

  // The search text lives in the URL too (?q=...), next to the tags.
  const query = searchParams.get("q") ?? "";
  const setQuery = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set("q", value);
      else params.delete("q");
      const qs = params.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [searchParams, pathname],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return releases
      .map((r) => ({
        ...r,
        groups: r.groups
          .filter((g) => !selected.length || selected.includes(g.name))
          .map((g) => ({ ...g, entries: needle ? g.entries.filter((e) => e.text.toLowerCase().includes(needle)) : g.entries }))
          .filter((g) => g.entries.length > 0),
      }))
      .filter((r) => r.groups.length > 0);
  }, [releases, selected, query]);

  // Highlight the release currently in view in the "On this page" list.
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const els = visible.map((r) => document.getElementById(anchorOf(r))).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-90px 0px -65% 0px" },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [visible]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-16">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="min-w-0 max-w-3xl">
          <div className="flex items-start justify-between gap-4">
            <h1 className="font-display text-4xl font-semibold tracking-[-0.03em] text-gray-900">Changelog</h1>
            <CopyPage markdown={markdown} pageUrl={pageUrl} subject="the AgenticSEO changelog" />
          </div>
          <p className="mt-4 text-base leading-relaxed text-gray-700">
            Every change we have shipped to AgenticSEO, newest first. Each release lists its new features, fixes and changes, so you can see what moved and when.
          </p>

          <div className="relative mt-8">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the changelog"
              aria-label="Search the changelog"
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {allTags.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by type of change">
              <span className="text-sm font-medium text-gray-500">Filters</span>
              {allTags.map((tag) => {
                const on = selected.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(tag)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      on ? "border-brand-700 bg-brand-700 text-white" : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
              {selected.length > 0 && (
                <button type="button" onClick={() => setSelected([])} className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800">
                  <X className="h-3 w-3" /> Clear
                </button>
              )}
            </div>
          )}

          <div className="mt-10 space-y-14">
            {visible.length === 0 && <p className="text-gray-600">No changes match your search or filters.</p>}
            {visible.map((release) => (
              <section key={release.version} id={anchorOf(release)} aria-labelledby={`${anchorOf(release)}-title`} className="scroll-mt-24 md:grid md:grid-cols-[9.5rem_minmax(0,1fr)] md:gap-8">
                <div className="mb-4 md:mb-0">
                  <div className="md:sticky md:top-24">
                    <h2 id={`${anchorOf(release)}-title`} className="text-sm font-semibold text-brand-700">
                      {releaseLabel(release)}
                    </h2>
                    {release.version !== "Unreleased" && <p className="mt-1 text-sm text-gray-500">v{release.version}</p>}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {release.groups.map((g) => (
                        <span key={g.name} className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800">
                          {g.name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-6 border-l border-gray-200 pl-6 md:pl-8">
                  {release.groups.map((group) => (
                    <div key={group.name}>
                      <h3 className="text-base font-semibold text-gray-900">{group.name}</h3>
                      <ul className="mt-3 space-y-2 text-base leading-relaxed text-gray-700">
                        {group.entries.map((entry, i) => (
                          <li key={i} className="flex gap-3">
                            <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-300" />
                            <span className="min-w-0 flex-1">{renderText(entry.text)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>

        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-24">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">On this page</p>
            <ul className="mt-3 max-h-[70vh] space-y-1.5 overflow-y-auto border-l border-gray-200 text-sm">
              {visible.map((r) => {
                const id = anchorOf(r);
                const on = active === id;
                return (
                  <li key={r.version}>
                    <a
                      href={`#${id}`}
                      className={`-ml-px block border-l py-0.5 pl-3 ${on ? "border-brand-700 font-medium text-brand-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}
                    >
                      {r.version === "Unreleased" ? "Coming up" : `v${r.version}`}
                      {r.date && <span className="ml-1.5 text-xs text-gray-400">{monthLabel(r.date)}</span>}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="sticky top-24 mt-10">
            <SummarizeWithAi path="/changelog" />
          </div>
        </aside>
      </div>
    </main>
  );
}
