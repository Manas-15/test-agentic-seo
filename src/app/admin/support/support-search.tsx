import Link from "next/link";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Search box for tickets. Keeps the status and type filters when you search or clear the search. */
export function SupportSearch({ q, status, kind }: { q: string; status: string | null; kind: string | null }) {
  const clearParams = new URLSearchParams();
  if (status) clearParams.set("status", status);
  if (kind) clearParams.set("kind", kind);
  const clearHref = clearParams.toString() ? `/admin/support?${clearParams}` : "/admin/support";
  return (
    <form method="get" action="/admin/support" role="search" className="relative">
      {status ? <input type="hidden" name="status" value={status} /> : null}
      {kind ? <input type="hidden" name="kind" value={kind} /> : null}
      <Input
        type="search"
        name="q"
        defaultValue={q}
        placeholder="Search ref, subject, name or email"
        aria-label="Search tickets"
        className={`h-8 w-72 bg-white dark:bg-input/30 [&::-webkit-search-cancel-button]:hidden ${q ? "pr-16" : "pr-8"}`}
      />
      {q ? (
        <Link href={clearHref} aria-label="Clear search" title="Clear search" className="absolute inset-y-0 right-8 my-auto flex size-5 items-center justify-center text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </Link>
      ) : null}
      <button type="submit" aria-label="Search" className="absolute inset-y-0 right-2 my-auto flex size-5 items-center justify-center text-muted-foreground hover:text-foreground">
        <Search className="size-4" />
      </button>
    </form>
  );
}
