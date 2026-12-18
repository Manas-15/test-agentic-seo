"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Award, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

// Which badges this browser has already shown as earned, per site. Nothing else depends on it.
const key = (siteId: string) => `aseo.badges.seen.${siteId}`;
// Which badges already had their pop-up message. Separate from "seen": the pulse stays until the dialog is opened.
const toastKey = (siteId: string) => `aseo.badges.toasted.${siteId}`;
const CHANGED = "aseo-badges-seen";

function readList(k: string): string[] | null {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

function writeList(k: string, ids: string[]) {
  try {
    localStorage.setItem(k, JSON.stringify(ids));
  } catch {
    // Storage blocked: the message may show again next visit. Nothing breaks.
  }
}

function readSeen(siteId: string): string[] | null {
  return readList(key(siteId));
}

function writeSeen(siteId: string, ids: string[]) {
  writeList(key(siteId), ids);
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * Header button showing how many badges the site has earned. A newly earned badge makes it pulse with a
 * "New" label until the person opens it. The first visit records what is already earned without celebrating it.
 * `children` is the server-rendered ProgressCard, so the badge rules stay on the server.
 */
export function ProgressDialog({
  siteId,
  badges,
  children,
}: {
  siteId: string;
  badges: { id: string; name: string; earned: boolean }[];
  children: ReactNode;
}) {
  const earnedIds = badges.filter((b) => b.earned).map((b) => b.id);
  const earned = earnedIds.length;
  const [open, setOpen] = useState(false);
  // Names of the badges that were new when the person opened the dialog. Kept while it is open.
  const [celebrated, setCelebrated] = useState<string[]>([]);

  // "" on the server and on the first browser render, so the markup matches. The real value is read after mount.
  const unseen = useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGED, notify);
      return () => window.removeEventListener(CHANGED, notify);
    },
    () => {
      const seen = readSeen(siteId);
      if (seen === null) return "";
      return earnedIds.filter((id) => !seen.includes(id)).join(",");
    },
    () => "",
  );
  const unseenIds = unseen ? unseen.split(",") : [];

  // First visit to this site on this browser: remember what is already earned, so nothing pops up.
  useEffect(() => {
    if (readSeen(siteId) === null) {
      writeSeen(siteId, earnedIds);
      writeList(toastKey(siteId), earnedIds);
    }
    // Only the site decides whether this runs; earnedIds is read once for the first visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  // A badge earned while using the app: say so once, wherever the person is. Runs again after each page
  // load, because the layout gets fresh badge data on navigation.
  const unseenKey = unseenIds.join(",");
  useEffect(() => {
    if (!unseenKey) return;
    const announced = readList(toastKey(siteId)) ?? [];
    const fresh = unseenKey.split(",").filter((id) => !announced.includes(id));
    if (!fresh.length) return;
    const names = badges.filter((b) => fresh.includes(b.id)).map((b) => b.name);
    toast.success(names.length === 1 ? `New badge: ${names[0]}` : `${names.length} new badges`, {
      description: names.length === 1 ? "Open your progress to see it." : names.join(", "),
      duration: 8000,
      action: { label: "View", onClick: () => setOpen(true) },
    });
    writeList(toastKey(siteId), [...announced, ...fresh]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseenKey, siteId]);

  const handleOpen = (next: boolean) => {
    setOpen(next);
    if (next) {
      setCelebrated(badges.filter((b) => unseenIds.includes(b.id)).map((b) => b.name));
      if (unseenIds.length) writeSeen(siteId, earnedIds);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={
            "relative gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 text-brand-700 shadow-sm hover:bg-brand-100 hover:text-brand-800 dark:border-brand-900 dark:bg-brand-950 dark:text-brand-300" +
            (unseenIds.length ? " ring-2 ring-brand-500 ring-offset-2 ring-offset-background motion-safe:animate-pulse" : "")
          }
          aria-label={`Your progress: ${earned} of ${badges.length} badges earned${unseenIds.length ? ", new badge" : ""}`}
          title="Your progress"
        >
          <Award className="size-4" aria-hidden />
          <span className="tabular-nums text-sm font-semibold">
            {earned}/{badges.length}
          </span>
          {unseenIds.length > 0 && (
            <span className="ml-0.5 flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
              <Sparkles className="size-3" aria-hidden /> New
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className={celebrated.length ? "" : "sr-only"}>
          <DialogTitle>{celebrated.length ? "New badge earned!" : "Your progress"}</DialogTitle>
          <DialogDescription>{celebrated.length ? `You earned: ${celebrated.join(", ")}.` : "Your level, streak and badges for this site."}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
