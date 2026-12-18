"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { SiteRole } from "@/db/schema";
import { RolePicker } from "./role-picker";
import { setMemberRoleAction } from "./actions";

/** Role picker for one member or pending invite. Saves when changed. */
export function RoleSelect({ siteId, memberId, role }: { siteId: string; memberId: string; role: SiteRole }) {
  const [value, setValue] = useState<SiteRole>(role);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <RolePicker
      value={value}
      disabled={pending}
      className="w-28"
      onChange={(next) => {
        setValue(next);
        start(async () => {
          try {
            await setMemberRoleAction(siteId, memberId, next);
            router.refresh();
          } catch (err) {
            setValue(role);
            toast.error((err as Error).message || "Could not change the role. Try again.");
          }
        });
      }}
    />
  );
}
