import { Award, Flame, Lock } from "lucide-react";
import type { Badge, Level } from "@/lib/gamification";
import { Card } from "@/components/ui";
import { Progress } from "@/components/ui/progress";

/** Level, streak and badge wall for the site Home page. Plain server markup: nothing here needs the browser. */
export function ProgressCard({ badges, earnedCount, level, streak }: { badges: Badge[]; earnedCount: number; level: Level; streak: number }) {
  const next = level.nextAt === null ? "Top level reached" : `${level.published} of ${level.nextAt} articles to the next level`;
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Award className="size-4 text-brand-600" aria-hidden /> Your progress
        </span>
      }
      actions={
        <span className="flex items-center gap-3 text-sm">
          {streak > 0 && (
            <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400" title="Days in a row with a published article">
              <Flame className="size-4" aria-hidden /> {streak} {streak === 1 ? "day" : "days"}
            </span>
          )}
          <span className="tabular-nums text-muted-foreground">
            {earnedCount} of {badges.length} badges
          </span>
        </span>
      }
    >
      <div className="mb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-lg font-semibold tracking-tight">
            Level {level.index + 1}: {level.name}
          </p>
          <p className="text-sm text-muted-foreground">{next}</p>
        </div>
        <Progress value={level.percent} className="mt-2 h-2" />
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {badges.map((b) => (
          <li
            key={b.id}
            className={
              b.earned
                ? "flex gap-3 rounded-lg border border-brand-200 bg-brand-50/60 p-3 dark:border-brand-900 dark:bg-brand-950/30"
                : "flex gap-3 rounded-lg border border-dashed border-border p-3"
            }
          >
            <span
              className={
                b.earned
                  ? "flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white"
                  : "flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
              }
              aria-hidden
            >
              {b.earned ? <Award className="size-4" /> : <Lock className="size-4" />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                {b.name}
                {b.earned && <span className="sr-only"> (earned)</span>}
              </span>
              <span className="block text-xs text-muted-foreground">{b.hint}</span>
              {b.progress && <span className="mt-1 inline-block text-xs font-medium text-brand-700 dark:text-brand-300">{b.progress}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
