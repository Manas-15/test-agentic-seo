"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** One tip per main tab. `tab` is the path after the site (empty for the overview). */
export type TourStep = { tab: string; title: string; body: string };

export const TOUR_STEPS: TourStep[] = [
  {
    tab: "",
    title: "Home: what to do next",
    body: "Start here. It shows your next step, what is waiting for you and what the app did lately. Nothing goes live without you: send an article to WordPress with one click if you connected it, or download it and add it to your site yourself.",
  },
  { tab: "board", title: "Content", body: "Every article the app plans, writes and checks. The tabs show the calendar and the images. Open an article to read it, then copy or download it." },
  { tab: "performance", title: "Visibility", body: "Is the work paying off? See how people find you on Google and whether AI assistants name you, and check which pages Google shows." },
];

const DONE_KEY = "agenticseo:tour-done";

/** Dispatch this window event to show the tour again (the Help links in the sidebar do). */
export const TOUR_EVENT = "agenticseo:tour:start";

function isDone() {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    // Storage blocked: do not show the tour again and again.
    return true;
  }
}

function markDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // Nothing else to do: the tour simply closes.
  }
}

/**
 * First-visit tour of the site's tabs. A small tip sits next to each tab in the sidebar and the tab is highlighted.
 * Shown once per browser; Skip or Done closes it for good. If the tab is not on screen (narrow windows), the tip sits in the corner.
 */
export function AppTour({ siteId, steps = TOUR_STEPS }: { siteId: string; steps?: TourStep[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (isDone()) return;
    const t = setTimeout(() => setIndex(0), 800);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const start = () => setIndex(0);
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);

  useEffect(() => {
    if (index === null) return;
    const href =`/sites/${siteId}${steps[index].tab ? `/${steps[index].tab}` : ""}`;
    let target: HTMLElement | null = null;

    const place = () => {
      target?.classList.remove("ring-2", "ring-brand-500", "rounded-md");
      target = [...document.querySelectorAll<HTMLAnchorElement>(`a[href="${href}"]`)].find((a) => a.getBoundingClientRect().width > 0) ?? null;
      if (!target) return setPos(null);
      target.classList.add("ring-2", "ring-brand-500", "rounded-md");
      const r = target.getBoundingClientRect();
      setPos({ top: Math.max(12, Math.min(r.top, window.innerHeight - 240)), left: Math.min(r.right + 12, window.innerWidth - 300) });
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      target?.classList.remove("ring-2", "ring-brand-500", "rounded-md");
    };
  }, [index, siteId, steps]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      markDone();
      setIndex(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index]);

  const close = () => {
    markDone();
    setIndex(null);
  };

  if (index === null) return null;
  const step = steps[index];
  const last = index === steps.length - 1;

  return (
    <div
      role="dialog"
      aria-label={`Tip ${index + 1} of ${steps.length}: ${step.title}`}
      className="fixed z-50 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-lg"
      style={pos ? { top: pos.top, left: pos.left } : { right: 24, bottom: 24 }}
    >
      <div className="text-xs text-gray-500">
        Tip {index + 1} of {steps.length}
      </div>
      <div className="mt-1 text-sm font-semibold text-gray-900">{step.title}</div>
      <p className="mt-1 text-sm leading-relaxed text-gray-600">{step.body}</p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={close} className="text-xs text-gray-500 hover:underline">
          Skip tour
        </button>
        <div className="flex gap-2">
          {index > 0 && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setIndex(index - 1)}>
              Back
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => (last ? close() : setIndex(index + 1))}>
            {last ? "Done" : "Next"}
          </Button>
        </div>
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {steps.map((_, i) => (
          <span key={i} className={`h-1 w-4 rounded ${i === index ? "bg-brand-600" : "bg-gray-200"}`} />
        ))}
      </div>
    </div>
  );
}
