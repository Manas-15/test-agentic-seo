import { buildProgress, level, publishStreak } from "@/lib/gamification";

const NOW = new Date("2026-12-07T12:00:00Z");
const daysBefore = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const published = (...ages: number[]) => ages.map((a) => ({ status: "published", completedAt: daysBefore(a) }));
const base = { setupRequiredDone: 0, setupRequiredTotal: 3, setupAllDone: false, now: NOW };
const badge = (p: ReturnType<typeof buildProgress>, id: string) => p.badges.find((b) => b.id === id)!;

describe("buildProgress", () => {
  it("gives nothing to a brand-new site", () => {
    const p = buildProgress({ ...base, tickets: [] });
    expect(p.earnedCount).toBe(0);
    expect(p.level.index).toBe(0);
    expect(p.streak).toBe(0);
    expect(badge(p, "first-publish").progress).toBe("0 of 1");
  });

  it("earns First draft for work in progress but not for backlog or todo", () => {
    expect(badge(buildProgress({ ...base, tickets: [{ status: "todo", completedAt: null }] }), "first-draft").earned).toBe(false);
    expect(badge(buildProgress({ ...base, tickets: [{ status: "qa", completedAt: null }] }), "first-draft").earned).toBe(true);
  });

  it("counts only published articles toward publish badges", () => {
    const p = buildProgress({ ...base, tickets: [...published(1, 2, 3, 4, 5), { status: "ready", completedAt: null }] });
    expect(badge(p, "five-live").earned).toBe(true);
    expect(badge(p, "ten-strong").progress).toBe("5 of 10");
  });

  it("marks On a roll when three articles land in the last week", () => {
    expect(badge(buildProgress({ ...base, tickets: published(1, 2, 3) }), "on-a-roll").earned).toBe(true);
    expect(badge(buildProgress({ ...base, tickets: published(1, 2, 20) }), "on-a-roll").progress).toBe("2 of 3 this week");
  });

  it("needs a publish in each of three weeks for Steady hand", () => {
    expect(badge(buildProgress({ ...base, tickets: published(2, 9, 16) }), "steady-hand").earned).toBe(true);
    expect(badge(buildProgress({ ...base, tickets: published(2, 16) }), "steady-hand").earned).toBe(false);
  });

  it("tracks setup in two steps: required, then everything", () => {
    const req = buildProgress({ ...base, tickets: [], setupRequiredDone: 3, setupRequiredTotal: 3, setupAllDone: false });
    expect(badge(req, "setup").earned).toBe(true);
    expect(badge(req, "fully-equipped").earned).toBe(false);
    const all = buildProgress({ ...base, tickets: [], setupRequiredDone: 3, setupRequiredTotal: 3, setupAllDone: true });
    expect(badge(all, "fully-equipped").earned).toBe(true);
  });

  it("does not award Ready to go when there are no required steps", () => {
    expect(badge(buildProgress({ ...base, tickets: [], setupRequiredTotal: 0 }), "setup").earned).toBe(false);
  });
});

describe("publishStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(publishStreak([daysBefore(0), daysBefore(1), daysBefore(2)], NOW)).toBe(3);
  });

  it("keeps the streak alive until the end of today", () => {
    expect(publishStreak([daysBefore(1), daysBefore(2)], NOW)).toBe(2);
  });

  it("breaks on a missed day", () => {
    expect(publishStreak([daysBefore(0), daysBefore(2)], NOW)).toBe(1);
  });
});

describe("level", () => {
  it("moves up at each threshold and reports progress to the next", () => {
    expect(level(0).name).toBe("Getting started");
    expect(level(1).name).toBe("First publish");
    expect(level(2)).toMatchObject({ index: 1, nextAt: 3, percent: 50 });
  });

  it("is complete at the top level", () => {
    expect(level(40)).toMatchObject({ name: "Legend", nextAt: null, percent: 100 });
  });
});
