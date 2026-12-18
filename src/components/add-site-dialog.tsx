"use client";

import { useState } from "react";
import { createSiteAction } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui";

/** "Add site" button that opens a popup with the site form. */
export function AddSiteDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add site</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a site</DialogTitle>
          <DialogDescription>Add a website to start. You can add the keys and settings later.</DialogDescription>
        </DialogHeader>
        <ActionForm action={createSiteAction} submitLabel="Add site" onCancel={() => setOpen(false)}>
          <Field label="Site name">
            <Input name="name" placeholder="Acme Payroll" required />
          </Field>
          <Field label="Website URL">
            <Input name="siteUrl" placeholder="https://acme.com" required />
          </Field>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
