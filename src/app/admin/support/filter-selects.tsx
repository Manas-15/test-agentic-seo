"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";

/** Status and type dropdowns. Each change updates the URL, so the filters stay in the link and survive a reload. */
export function SupportFilters({
  q,
  status,
  kind,
  statuses,
  kinds,
  kindLabel,
}: {
  q: string;
  status: string | null;
  kind: string | null;
  statuses: readonly string[];
  kinds: readonly string[];
  kindLabel: Record<string, string>;
}) {
  const router = useRouter();
  function go(nextStatus: string | null, nextKind: string | null) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (nextStatus) params.set("status", nextStatus);
    if (nextKind) params.set("kind", nextKind);
    const qs = params.toString();
    router.push(qs ? `/admin/support?${qs}` : "/admin/support");
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Status</span>
        <NativeSelect className="rounded-lg bg-white dark:bg-white" value={status ?? ""} onChange={(e) => go(e.target.value || null, kind)} aria-label="Filter by status">
          <option value="">All</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Type</span>
        <NativeSelect className="rounded-lg bg-white dark:bg-white" value={kind ?? ""} onChange={(e) => go(status, e.target.value || null)} aria-label="Filter by type">
          <option value="">All</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {kindLabel[k] ?? k}
            </option>
          ))}
        </NativeSelect>
      </label>
    </div>
  );
}
