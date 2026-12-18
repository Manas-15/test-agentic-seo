"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRightIcon, CircleDashedIcon, CircleDotIcon, RocketIcon, SearchIcon, TagIcon, type LucideIcon } from "lucide-react";
import type { RoadmapItem, RoadmapSection } from "@/lib/content";
import { cn } from "@/lib/utils";

const STATUS: Record<string, { icon: LucideIcon; tone: string }> = {
  "Planned": { icon: CircleDotIcon, tone: "text-gray-500" },
  "In progress": { icon: CircleDashedIcon, tone: "text-amber-500" },
  Shipped: { icon: RocketIcon, tone: "text-emerald-600" },
};

const FILTERS = ["All updates", "Planned", "In progress", "Shipped"] as const;

function matches(item: RoadmapItem, q: string) {
  return !q || `${item.tag} ${item.title} ${item.description}`.toLowerCase().includes(q);
}

export function RoadmapBoard({ sections }: { sections: RoadmapSection[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All updates");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      sections
        .filter((s) => filter === "All updates" || s.title === filter)
        .map((s) => ({ ...s, items: s.items.filter((i) => matches(i, q)) }))
        .filter((s) => s.items.length > 0),
    [sections, filter, q],
  );

  return (
    <section className="mx-auto max-w-5xl px-4 py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Roadmap updates</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative block">
            <span className="sr-only">Search roadmap</span>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-brand-300 sm:w-56"
            />
          </label>
          <div role="tablist" className="flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-white p-1 shadow-sm">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                  filter === f ? "bg-gray-100 text-gray-900" : "text-gray-600 hover:text-gray-900",
                )}
              >
                {f !== "All updates" ? <FilterIcon status={f} /> : null}
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-10 text-sm text-gray-500">Nothing matches that search yet.</p>
      ) : null}

      {visible.map((section) => {
        const status = STATUS[section.title] ?? { icon: CircleDotIcon, tone: "text-gray-700" };
        const Icon = status.icon;
        return (
          <div key={section.title} className="mt-10">
            <h3 className={cn("flex items-center gap-2 text-sm font-semibold uppercase tracking-wide", status.tone)}>
              <Icon className="h-4 w-4" /> {section.title}
              <span className="font-normal text-gray-400">{section.items.length}</span>
            </h3>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {section.items.map((item) => (
                <li key={item.title} className="flex flex-col rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-[15px] font-semibold leading-snug text-gray-900">{item.title}</h4>
                    <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", status.tone)} />
                  </div>
                  {item.description ? <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.description}</p> : null}
                  <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-gray-500">
                    {item.tag ? (
                      <span className="inline-flex items-center gap-1.5">
                        <TagIcon className="h-3.5 w-3.5" /> {item.tag}
                      </span>
                    ) : <span />}
                    <div className="flex flex-wrap justify-end gap-x-3 gap-y-1">
                      {item.links.map((link) => (
                        <CardLink key={link.href + link.label} link={link} />
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function FilterIcon({ status }: { status: string }) {
  const { icon: Icon, tone } = STATUS[status];
  return <Icon className={cn("h-4 w-4", tone)} />;
}

function CardLink({ link }: { link: { label: string; href: string } }) {
  const cls = "inline-flex items-center gap-0.5 font-medium text-gray-700 hover:text-gray-900 hover:underline";
  const external = /^https?:\/\//.test(link.href);
  const inner = <>{link.label} <ChevronRightIcon className="h-3.5 w-3.5" /></>;
  if (external) {
    return <a href={link.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>;
  }
  return <Link href={link.href} className={cls}>{inner}</Link>;
}
