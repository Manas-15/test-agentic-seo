import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  action: { box: "border-brand-200 bg-brand-50/60 dark:border-brand-900 dark:bg-brand-950/30", icon: Info, iconClass: "text-brand-600" },
  warn: { box: "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30", icon: AlertTriangle, iconClass: "text-amber-600" },
  good: { box: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30", icon: CheckCircle2, iconClass: "text-emerald-600" },
  busy: { box: "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/30", icon: Loader2, iconClass: "animate-spin text-sky-600" },
} as const;

/**
 * The one box on an article page that says what is going on and what to do next, in plain words.
 * `items` are short reasons (for example the quality problems). `children` are the buttons.
 */
export function NextStep({
  tone,
  title,
  body,
  items,
  children,
}: {
  tone: keyof typeof TONES;
  title: string;
  body?: ReactNode;
  items?: string[];
  children?: ReactNode;
}) {
  const t = TONES[tone];
  const Icon = t.icon;
  return (
    <section aria-label="What to do next" className={cn("rounded-xl border p-4", t.box)}>
      <div className="flex gap-3">
        <Icon className={cn("mt-0.5 size-5 shrink-0", t.iconClass)} aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="text-base font-semibold leading-snug">{title}</h2>
          {body && <div className="text-sm text-muted-foreground">{body}</div>}
          {items && items.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          {children && <div className="flex flex-wrap items-center gap-2 pt-1">{children}</div>}
        </div>
      </div>
    </section>
  );
}
