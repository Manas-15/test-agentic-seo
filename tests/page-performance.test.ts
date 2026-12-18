import { diagnosePerformance, performanceBrief } from "@/lib/agents/content-context";

const p = (o: Partial<{ impressions: number; clicks: number; ctr: number; position: number | null }>) => ({ url: "https://a.test/x", days: 28, clicks: 0, impressions: 185, ctr: 0, position: 24 as number | null, ...o });

describe("diagnosePerformance", () => {
  it("185 impressions, 0 clicks, page 3 is a ranking problem", () => {
    expect(diagnosePerformance(p({}))).toBe("ranking");
    expect(performanceBrief(p({}), "profound alternatives")).toMatch(/RANKING is the problem/);
  });
  it("page one with almost no clicks is a snippet problem", () => {
    expect(diagnosePerformance(p({ position: 5, ctr: 0.005, clicks: 1 }))).toBe("snippet");
  });
  it("page one with clicks is healthy", () => {
    expect(diagnosePerformance(p({ position: 4, ctr: 0.08, clicks: 15 }))).toBe("healthy");
  });
  it("little or no data is not judged", () => {
    expect(diagnosePerformance(null)).toBe("no_data");
    expect(diagnosePerformance(p({ impressions: 5 }))).toBe("no_data");
  });
});
