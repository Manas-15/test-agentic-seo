import { siteNav } from "@/components/app-nav";

describe("siteNav", () => {
  it("shows exactly 6 menus in the planned order", () => {
    const items = siteNav("abc", { openArticles: 0, failed: false }).flatMap((g) => g.items);
    expect(items.map((i) => i.label)).toEqual(["Home", "Articles", "Results", "Activity", "Settings", "Help"]);
  });

  it("keeps old page URLs reachable as tabs", () => {
    const hrefs = siteNav("abc", { openArticles: 1, failed: true }).flatMap((g) => g.items.flatMap((i) => [i.href, ...(i.also ?? [])]));
    for (const p of ["board", "calendar", "images", "performance", "insights", "impact", "indexing", "activity", "usage", "lessons"]) {
      expect(hrefs).toContain(`/sites/abc/${p}`);
    }
  });
});
