"use client";

import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconAction } from "@/app/admin/icon-actions";
import { deleteAccountAction } from "@/app/admin/accounts/actions";

/** The Delete icon in an account row. Asks first, then shows the result as a toast. */
export function DeleteAccountButton({ id, email }: { id: string; email: string }) {
  return (
    <IconAction
      label={`Delete ${email}`}
      danger
      confirm={`Delete ${email} and everything it owns (sites, articles, credits)? This cannot be undone.`}
      run={async () => {
        const r = await deleteAccountAction(id);
        if (r.ok) toast.success(r.message);
        else toast.error(r.message);
      }}
    >
      <Trash2 className="size-4" />
    </IconAction>
  );
}
