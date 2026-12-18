"use client";

import { SelectContent, SelectItem, SelectTrigger, SelectValue, Select } from "@/components/ui/select";
import type { SiteRole } from "@/db/schema";

const ROLES: { value: SiteRole; label: string }[] = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
];

/** Role picker used by the invite dialog and the member rows. Radix popup: no native select flicker. */
export function RolePicker({ value, onChange, disabled, className }: { value: SiteRole; onChange: (role: SiteRole) => void; disabled?: boolean; className?: string }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SiteRole)} disabled={disabled}>
      <SelectTrigger className={className ?? "w-full"} aria-label="Role">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((r) => (
          <SelectItem key={r.value} value={r.value}>
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
