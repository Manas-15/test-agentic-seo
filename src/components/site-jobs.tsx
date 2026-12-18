"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export type RunningJob = { id: string; label: string };

const SiteJobsContext = createContext<RunningJob[]>([]);

/** The queued and running background jobs of the current site, from the site layout. */
export function SiteJobsProvider({ jobs, children }: { jobs: RunningJob[]; children: ReactNode }) {
  return <SiteJobsContext.Provider value={jobs}>{children}</SiteJobsContext.Provider>;
}

/**
 * True while a background job of this site is queued or running. Buttons that start work wait for it,
 * so a second action cannot run on top of the first one.
 */
export function useSiteBusy() {
  return useContext(SiteJobsContext).length > 0;
}

/** Shows what is running for this site, and refreshes the page until it finishes so results appear by themselves. */
export function RunningJobsBanner() {
  const jobs = useContext(SiteJobsContext);
  const router = useRouter();
  const active = jobs.length > 0;

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [active, router]);

  if (!active) return null;
  return (
    <div role="status" className="mb-4 flex items-start gap-3 rounded-md border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
      <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
      <div className="min-w-0">
        <div className="font-medium">{jobs.length === 1 ? `${jobs[0].label} is running` : `${jobs.length} jobs are running`}</div>
        <div className="text-xs text-brand-800">
          It runs in the background, so you can leave this page. Other actions on this site wait until it finishes.
        </div>
        {jobs.length > 1 && (
          <ul className="mt-1 list-disc pl-5 text-xs text-brand-800">
            {jobs.map((j) => (
              <li key={j.id}>{j.label}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
