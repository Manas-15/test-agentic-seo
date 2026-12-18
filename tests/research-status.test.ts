import { researchStatus } from "@/lib/research-status";

const ago = (h: number) => new Date(Date.now() - h * 3600_000);
const run = (status: string, error: string | null = null, at: Date | null = ago(1)) => ({ siteId: "s", status, error, at });

describe("researchStatus", () => {
  it("says it has not run yet, not never, when there is no run", () => expect(researchStatus(null).text).toBe("has not run yet"));
  it("shows a failure with its reason instead of never", () => {
    const r = researchStatus(null, run("failed", "The AI is not available right now."));
    expect(r.failed).toBe(true);
    expect(r.text).toMatch(/^failed 1 h ago: The AI is not available right now$/);
  });
  it("keeps the last good run next to a newer failure", () => {
    const r = researchStatus(ago(48), run("failed", "Search Console is not connected"));
    expect(r.text).toMatch(/failed 1 h ago: Search Console is not connected\. It last worked 2 d ago/);
  });
  it("ignores an old failure after a newer success", () => {
    const r = researchStatus(ago(1), run("failed", "x", ago(5)));
    expect(r.failed).toBe(false);
    expect(r.text).toBe("last worked 1 h ago");
  });
  it("reports a running or queued job", () => {
    expect(researchStatus(null, run("running")).text).toBe("is running now");
    expect(researchStatus(null, run("queued")).text).toBe("is waiting to start");
  });
});
