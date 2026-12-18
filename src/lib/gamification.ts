// Badges, levels and streaks for a site. Everything is worked out from data the app already stores
// (ticket statuses, when each article was published, and whether setup is done), so nothing new is saved.
// Pure functions only: no database or server imports, so the rules can be tested on their own.

export type ProgressTicket = { status: string; completedAt: Date | null };

export type ProgressInput = {
  tickets: ProgressTicket[];
  /** Required setup steps done, out of the total. */
  setupRequiredDone: number;
  setupRequiredTotal: number;
  /** Every setup step (required and optional) done. */
  setupAllDone: boolean;
  now?: Date;
};

export type Badge = {
  id: string;
  name: string;
  hint: string;
  earned: boolean;
  /** Shown as a small tag: how far along the badge is, for example "3 of 5". Null when earned or not countable. */
  progress: string | null;
};

export type Level = { index: number; name: string; published: number; nextAt: number | null; percent: number };

const DAY = 86_400_000;

/** Statuses that mean a draft has been written at least once. */
const WRITTEN = new Set(["qa", "rewrite", "ready", "publishing", "published"]);

const LEVELS: { at: number; name: string }[] = [
  { at: 0, name: "Getting started" },
  { at: 1, name: "First publish" },
  { at: 3, name: "Steady writer" },
  { at: 6, name: "Search regular" },
  { at: 10, name: "Content engine" },
  { at: 20, name: "Site expert" },
  { at: 35, name: "Legend" },
];

export function publishedDates(tickets: ProgressTicket[]): Date[] {
  return tickets.filter((t) => t.status === "published" && t.completedAt).map((t) => t.completedAt as Date);
}

/** Days in a row, counting back from today, that had at least one published article. */
export function publishStreak(dates: Date[], now: Date): number {
  const dayKeys = new Set(dates.map((d) => Math.floor(d.getTime() / DAY)));
  let today = Math.floor(now.getTime() / DAY);
  // A streak still counts if nothing was published yet today: start from yesterday.
  if (!dayKeys.has(today)) today -= 1;
  let streak = 0;
  while (dayKeys.has(today)) {
    streak += 1;
    today -= 1;
  }
  return streak;
}

/** How many of the last three 7-day weeks (this one included) had a published article. */
function weeksInARow(dates: Date[], now: Date, weeks = 3): number {
  let count = 0;
  for (let k = 0; k < weeks; k++) {
    const end = now.getTime() - k * 7 * DAY;
    const start = end - 7 * DAY;
    if (dates.some((d) => d.getTime() > start && d.getTime() <= end)) count += 1;
    else break;
  }
  return count;
}

export function level(publishedCount: number): Level {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) if (publishedCount >= LEVELS[i].at) index = i;
  const current = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  const span = next ? next.at - current.at : 1;
  const percent = next ? Math.min(100, Math.round(((publishedCount - current.at) / span) * 100)) : 100;
  return { index, name: current.name, published: publishedCount, nextAt: next ? next.at : null, percent };
}

export function buildProgress(input: ProgressInput): { badges: Badge[]; earnedCount: number; level: Level; streak: number } {
  const now = input.now ?? new Date();
  const published = publishedDates(input.tickets);
  const publishedCount = published.length;
  const written = input.tickets.some((t) => WRITTEN.has(t.status));
  const recentWeek = published.filter((d) => d.getTime() > now.getTime() - 7 * DAY).length;
  const streak = publishStreak(published, now);
  const weeks = weeksInARow(published, now);

  const countBadge = (id: string, name: string, hint: string, goal: number): Badge => ({
    id,
    name,
    hint,
    earned: publishedCount >= goal,
    progress: publishedCount >= goal ? null : `${publishedCount} of ${goal}`,
  });

  const badges: Badge[] = [
    {
      id: "setup",
      name: "Ready to go",
      hint: "Finish the required setup steps.",
      earned: input.setupRequiredTotal > 0 && input.setupRequiredDone >= input.setupRequiredTotal,
      progress: input.setupRequiredDone >= input.setupRequiredTotal ? null : `${input.setupRequiredDone} of ${input.setupRequiredTotal}`,
    },
    {
      id: "fully-equipped",
      name: "Fully equipped",
      hint: "Turn on every optional extra too: analytics, keyword sources, product facts.",
      earned: input.setupAllDone,
      progress: null,
    },
    {
      id: "first-draft",
      name: "First draft",
      hint: "Write your first article.",
      earned: written,
      progress: null,
    },
    countBadge("first-publish", "First publish", "Publish your first article.", 1),
    countBadge("five-live", "Five live", "Publish five articles.", 5),
    countBadge("ten-strong", "Ten strong", "Publish ten articles.", 10),
    countBadge("twenty-five", "Quarter century", "Publish twenty-five articles.", 25),
    {
      id: "on-a-roll",
      name: "On a roll",
      hint: "Publish three articles in one week.",
      earned: recentWeek >= 3,
      progress: recentWeek >= 3 ? null : `${recentWeek} of 3 this week`,
    },
    {
      id: "steady-hand",
      name: "Steady hand",
      hint: "Publish at least one article a week, three weeks in a row.",
      earned: weeks >= 3,
      progress: weeks >= 3 ? null : `${weeks} of 3 weeks`,
    },
    {
      id: "streak-7",
      name: "Week streak",
      hint: "Publish on seven days in a row.",
      earned: streak >= 7,
      progress: streak >= 7 ? null : `${streak} of 7 days`,
    },
  ];

  return { badges, earnedCount: badges.filter((b) => b.earned).length, level: level(publishedCount), streak };
}
