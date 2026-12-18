"use client";

import { TOUR_EVENT } from "@/components/app-tour";

/** Card on the Help page that starts the guided tour again. */
export function ShowTourCard() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}
      className="rounded-xl border border-brand-200 bg-brand-50 p-5 text-left transition-colors hover:border-brand-400 dark:border-brand-900 dark:bg-brand-950"
    >
      <div className="font-semibold">Show the guided tour</div>
      <div className="mt-1 text-sm text-muted-foreground">3 short stops</div>
    </button>
  );
}
