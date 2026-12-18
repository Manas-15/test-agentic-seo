"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { FormState } from "@/app/actions";

/**
 * Save as draft and Review and publish. Publishing asks first, because it makes the article live (or changes a live page).
 * The result, or the real reason it failed, shows under the buttons.
 */
export function PublishButtons({
  run,
  updatesLivePage,
  canDraft,
  targetLabel,
}: {
  run: (mode: "draft" | "publish") => Promise<FormState>;
  /** True when the article replaces a page that is already live. */
  updatesLivePage: boolean;
  /** False when the page is live: WordPress cannot keep a separate draft of a live post. */
  canDraft: boolean;
  targetLabel: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<FormState>(null);
  const go = (mode: "draft" | "publish") => {
    setAsking(false);
    setResult(null);
    start(async () => {
      setResult(await run(mode));
      router.refresh();
    });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {canDraft && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => go("draft")}>
            {pending ? "Sending..." : `Save as draft in ${targetLabel}`}
          </Button>
        )}
        <Button type="button" disabled={pending} onClick={() => setAsking(true)}>
          {updatesLivePage ? "Review and update the live page" : "Review and publish"}
        </Button>
      </div>
      {result?.message && <p className={`rounded-md px-3 py-2 text-sm ${result.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>{result.message}</p>}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{updatesLivePage ? "Update the live page?" : `Publish to ${targetLabel}?`}</DialogTitle>
            <DialogDescription>
              {updatesLivePage
                ? `This replaces the text of the page that is live now on ${targetLabel}. It keeps its address. Read the draft first: the old text is kept in WordPress revisions, but visitors will see the new text at once.`
                : `The article goes live on ${targetLabel} now, with its images. Read the draft first. You can still edit or unpublish it in ${targetLabel}.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => go("publish")}>
              {updatesLivePage ? "Update the page" : "Publish now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
