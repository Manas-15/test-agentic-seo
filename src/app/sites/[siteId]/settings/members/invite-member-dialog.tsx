"use client";

import { useState } from "react";
import type { SiteRole } from "@/db/schema";
import { RolePicker } from "./role-picker";
import { UserPlus } from "lucide-react";
import { ActionForm } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { inviteMemberAction } from "./actions";

/** "Invite teammate" button that opens a popup: email, role, and send. The person gets an email with an invite link. */
export function InviteMemberDialog({ siteId, siteName }: { siteId: string; siteName: string }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<SiteRole>("member");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="mr-1.5 size-4" aria-hidden />
          Invite teammate
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>They get an email with a link to join {siteName}. After they accept, they log in with that email.</DialogDescription>
        </DialogHeader>
        <ActionForm
          action={inviteMemberAction.bind(null, siteId)}
          submitLabel="Send invitation"
          onCancel={() => setOpen(false)}
          onSuccess={() => setOpen(false)}
        >
          <Field label="Email">
            <Input name="email" type="email" placeholder="teammate@company.com" required />
          </Field>
          <Field label="Role" help="Admins can invite people, change roles and remove members. Members can use the site.">
            <input type="hidden" name="role" value={role} />
            <RolePicker value={role} onChange={setRole} />
          </Field>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
