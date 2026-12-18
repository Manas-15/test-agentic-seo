import Link from "next/link";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Shared controls for admin lists. Search, sort and page live in the URL, so they survive a reload and work without JavaScript.

export type ListState = { q?: string; sort?: string; dir?: "asc" | "desc"; page?: number; status?: string };

/** The URL for a list page with the given search, sort and page. Empty settings are left out. */
export function listHref(base: string, s: ListState) {
  const params = new URLSearchParams();
  if (s.q) params.set("q", s.q);
  if (s.sort) params.set("sort", s.sort);
  if (s.dir) params.set("dir", s.dir);
  if (s.status) params.set("status", s.status);
  if (s.page && s.page > 1) params.set("page", String(s.page));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Search field. Submitting it starts again at page 1 and keeps the current sort. */
export function SearchBox({ base, q, placeholder, sort, dir, status }: { base: string; q: string; placeholder: string; sort?: string; dir?: string; status?: string }) {
  return (
    <form method="get" action={base} role="search" className="relative">
      {sort ? <input type="hidden" name="sort" value={sort} /> : null}
      {dir ? <input type="hidden" name="dir" value={dir} /> : null}
      {status ? <input type="hidden" name="status" value={status} /> : null}
      <Input
        type="search"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`h-8 w-72 bg-white dark:bg-input/30 [&::-webkit-search-cancel-button]:hidden ${q ? "pr-16" : "pr-8"}`}
      />
      {q ? (
        <Link href={listHref(base, { sort, dir: dir as "asc" | "desc" | undefined, status })} aria-label="Clear search" title="Clear search" className="absolute inset-y-0 right-8 my-auto flex size-5 items-center justify-center text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </Link>
      ) : null}
      <button type="submit" aria-label="Search" className="absolute inset-y-0 right-2 my-auto flex size-5 items-center justify-center text-muted-foreground hover:text-foreground">
        <Search className="size-4" />
      </button>
    </form>
  );
}

/** A column header that sorts the list. Clicking the active column flips its direction; another column starts at `firstDir`. */
export function SortLink({ label, by, current, dir, firstDir = "desc", state, base, className }: { label: string; by: string; current: string; dir: "asc" | "desc"; firstDir?: "asc" | "desc"; state: ListState; base: string; className?: string }) {
  const active = by === current;
  const nextDir = active ? (dir === "asc" ? "desc" : "asc") : firstDir;
  const mark = active ? (dir === "asc" ? " ↑" : " ↓") : "";
  return (
    <Link href={listHref(base, { ...state, sort: by, dir: nextDir, page: 1 })} className={`hover:underline ${className ?? ""}`}>
      {label}
      {mark}
    </Link>
  );
}

/** Previous and Next, shown only when there is more than one page. */
export function Pager({ base, state, page, pageCount, pageSize }: { base: string; state: ListState; page: number; pageCount: number; pageSize: number }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t px-2 py-3 text-sm">
      <span className="text-muted-foreground tabular-nums">
        Page {page} of {pageCount} · {pageSize} per page
      </span>
      <div className="flex gap-2">
        {page <= 1 ? (
          <Button size="sm" variant="outline" disabled>
            Previous
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline">
            <Link href={listHref(base, { ...state, page: page - 1 })}>Previous</Link>
          </Button>
        )}
        {page >= pageCount ? (
          <Button size="sm" variant="outline" disabled>
            Next
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline">
            <Link href={listHref(base, { ...state, page: page + 1 })}>Next</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
