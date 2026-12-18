"use client";

import { useState } from "react";
import { SupportForm } from "@/components/support-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Kind = "support" | "feedback" | "feature_request";

const CARDS: { kind: Kind; title: string; text: string; heading: string }[] = [
  { kind: "support", title: "Contact support", text: "We reply within 2 working days", heading: "Contact support" },
  { kind: "feedback", title: "Send feedback", text: "Tell us what you think", heading: "Send feedback" },
  { kind: "feature_request", title: "Request a feature", text: "Tell us what to build", heading: "Request a feature" },
];

const card = "rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-brand-300";

/** Support, feedback and feature-request cards. Each opens the support form in a window, so the person stays on the page. */
export function SupportCards({ name, email, layout }: { name?: string | null; email: string; layout: "wide" | "small" }) {
  const [open, setOpen] = useState<Kind | null>(null);
  const shown = CARDS.filter((c) => (layout === "wide" ? c.kind === "support" : c.kind !== "support"));
  const current = CARDS.find((c) => c.kind === open);
  return (
    <>
      {shown.map((c) => (
        <button key={c.kind} type="button" onClick={() => setOpen(c.kind)} className={card}>
          <div className="font-semibold">{c.title}</div>
          <div className="mt-1 text-sm text-muted-foreground">{c.text}</div>
        </button>
      ))}
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{current?.heading}</DialogTitle>
            <DialogDescription>Tell us what happened or what you think. We reply by email, usually within two working days.</DialogDescription>
          </DialogHeader>
          {open && <SupportForm key={open} initialKind={open} defaultName={name ?? ""} defaultEmail={email} onCancel={() => setOpen(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
