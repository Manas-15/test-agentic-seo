"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { createAccountAction } from "@/app/admin/accounts/actions";

// Plain labels, not imported from lib/plans: that module pulls the database driver into the browser bundle.
const PLANS = [
  { id: "free", label: "Free" },
  { id: "starter", label: "Starter" },
  { id: "pro", label: "Pro" },
  { id: "internal", label: "Internal (no charge, no limits)" },
] as const;

/** "+ Add" in the admin accounts header: a popup that creates an account by hand. Results show as toasts. */
export function AddAccountDialog() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    start(async () => {
      const r = await createAccountAction(fd);
      if (r.ok) {
        toast.success(r.message);
        setOpen(false);
      } else {
        toast.error(r.message);
      }
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add an account</DialogTitle>
          </DialogHeader>
          <form action={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-account-email">Email</Label>
              <Input id="new-account-email" name="email" type="email" required autoFocus placeholder="name@company.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-account-name">Name (optional)</Label>
              <Input id="new-account-name" name="name" placeholder="Defaults to the part of the email before @" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-account-plan">Plan</Label>
              <NativeSelect id="new-account-plan" name="plan" defaultValue="free">
                {PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating..." : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
