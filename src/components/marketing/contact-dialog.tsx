"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SupportForm } from "@/components/support-form";

/** "Contact us" button that opens the support form in a dialog. Replies come by email. */
export function ContactDialog({ size = "lg", variant = "outline" }: { size?: "default" | "lg"; variant?: "outline" | "default" }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size={size} variant={variant}>
          Contact us
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Contact us</DialogTitle>
          <DialogDescription>Tell us what you need. We reply by email, usually within two working days.</DialogDescription>
        </DialogHeader>
        <SupportForm />
      </DialogContent>
    </Dialog>
  );
}
