// The three content emails: the morning "ready to publish" alert, the weekly AI answers report, and the weekly content
// impact email. Pure rules and rendering, no database.

process.env.APP_SECRET = "test-secret-for-content-email";
process.env.APP_URL = "http://localhost:3000";

import { NOTIFICATION_KINDS, notificationPrefs } from "@/lib/notification-kinds";
import { CONTENT_EMAILS, contentStep } from "@/lib/content-email/schedule";
import { changeWords, clickWeeks, percent, summarizeAiAnswers } from "@/lib/content-email/summary";
import { renderAiAnswersEmail, renderImpactEmail, renderReadyEmail } from "@/lib/content-email/render";
import type { AiPrompt, AiPromptCheck } from "@/db/schema";

const NOW = new Date("2026-11-08T08:00:00Z");
const daysBefore = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

let seq = 0;
function check(promptId: string, daysAgo: number, over: Partial<AiPromptCheck> = {}): AiPromptCheck {
  seq += 1;
  return {
    id: `c${seq}`,
    siteId: "site-1",
    promptId,
    engine: "chatgpt",
    model: "",
    mentioned: false,
    cited: false,
    citedUrls: [],
    citedDomains: [],
    competitors: [],
    answerExcerpt: "",
    error: null,
    jobId: null,
    round: null,
    createdAt: daysBefore(daysAgo) as unknown as Date,
    ...over,
  } as AiPromptCheck;
}

const prompt = (id: string, text: string, demand: number) =>
  ({ id, siteId: "site-1", prompt: text, demand, active: true } as unknown as AiPrompt);

describe("content email schedule", () => {
  it("has one notification switch per email, on by default", () => {
    const prefs = notificationPrefs({});
    expect(prefs.readyAlert).toBe(true);
    expect(prefs.aiAnswers).toBe(true);
    expect(prefs.contentImpact).toBe(true);
    expect(NOTIFICATION_KINDS.map((k) => k.id)).toEqual(expect.arrayContaining(["readyAlert", "aiAnswers", "contentImpact"]));
  });

  it("the ready alert is daily, the other two weekly", () => {
    expect(CONTENT_EMAILS.ready.frequency).toBe("daily");
    expect(CONTENT_EMAILS["ai-answers"].frequency).toBe("weekly");
    expect(CONTENT_EMAILS.impact.frequency).toBe("weekly");
  });

  it("gives each email its own step name, so the send row is unique per period", () => {
    expect(contentStep("ready", "2026-11-08")).toBe("ready-2026-11-08");
    expect(contentStep("ai-answers", "2026-W45")).toBe("ai-answers-2026-W45");
    expect(contentStep("impact", "2026-W45")).toBe("impact-2026-W45");
  });
});

describe("AI answers summary", () => {
  const prompts = [prompt("p1", "best payroll software for small business", 900), prompt("p2", "payroll tools for 5 staff", 200)];

  it("counts a run as visible when the brand is named or cited, over runs that returned an answer", () => {
    const checks = [
      check("p1", 1, { mentioned: true, competitors: ["Rival A"] }),
      check("p1", 2, { cited: true }),
      check("p1", 3),
      check("p1", 4, { error: "rate limit" }),
    ];
    const s = summarizeAiAnswers(checks, prompts, NOW);
    expect(s.runs).toBe(3);
    expect(s.visible).toBe(2);
    expect(s.rate).toBeCloseTo(2 / 3);
  });

  it("compares this week with last week and leaves the comparison empty when there was no earlier week", () => {
    const checks = [check("p1", 2, { mentioned: true }), check("p1", 9, { mentioned: false }), check("p1", 10, { mentioned: true })];
    const s = summarizeAiAnswers(checks, prompts, NOW);
    expect(s.rate).toBe(1);
    expect(s.prevRuns).toBe(2);
    expect(s.prevRate).toBe(0.5);
    const fresh = summarizeAiAnswers([check("p1", 2, { mentioned: true })], prompts, NOW);
    expect(fresh.prevRate).toBeNull();
  });

  it("returns the rivals named most often, as a share of this week's runs", () => {
    const checks = [
      check("p1", 1, { competitors: ["Rival A", "Rival B"] }),
      check("p1", 2, { competitors: ["Rival A"] }),
      check("p1", 3, { competitors: [] }),
      check("p1", 4, { competitors: [] }),
    ];
    const s = summarizeAiAnswers(checks, prompts, NOW);
    expect(s.competitors[0]).toEqual({ name: "Rival A", share: 0.5 });
    expect(s.competitors[1]).toEqual({ name: "Rival B", share: 0.25 });
  });

  it("lists the prompts checked this week by demand, and marks a prompt as showing when a round reaches half", () => {
    const checks = [check("p2", 1, { mentioned: true }), check("p1", 1), check("p1", 2)];
    const s = summarizeAiAnswers(checks, prompts, NOW);
    expect(s.prompts.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(s.prompts[0].showing).toBe(false);
    expect(s.prompts[1].showing).toBe(true);
  });

  it("has no rate when a site had no runs at all", () => {
    const s = summarizeAiAnswers([], prompts, NOW);
    expect(s.rate).toBeNull();
    expect(percent(s.rate)).toBe("no runs yet");
  });
});

describe("Search Console click weeks", () => {
  it("sums the 7 days to the last day and the 7 before, page by page", () => {
    const rows = [
      { page: "https://acme.test/a", date: "2026-11-07", clicks: 4 },
      { page: "https://acme.test/a", date: "2026-10-30", clicks: 3 }, // last week (25 Oct to 31 Oct)
      { page: "https://acme.test/a", date: "2026-10-24", clicks: 9 }, // two weeks back: ignored
      { page: "https://acme.test/b", date: "2026-10-28", clicks: 1 },
    ];
    const w = clickWeeks(rows, "2026-11-07");
    expect(w.cur.get("https://acme.test/a")).toBe(4);
    expect(w.prev.get("https://acme.test/a")).toBe(3);
    expect(w.cur.get("https://acme.test/b")).toBeUndefined();
    expect(w.prev.get("https://acme.test/b")).toBe(1);
  });

  it("words a change against last week, and says nothing when there is no earlier week", () => {
    expect(changeWords(12, 10)).toBe("up 20% on last week");
    expect(changeWords(7, 7)).toBe("flat on last week");
    expect(changeWords(5, 0)).toBeNull();
    expect(changeWords(5, null)).toBeNull();
  });
});

describe("content emails render", () => {
  const ctx = { to: "owner@acme.test", token: "tok-123" };

  it("the ready alert links each article back to the app, through the click tracker", () => {
    const m = renderReadyEmail(
      [{ siteId: "s1", siteName: "Acme", manual: true, id: "t1", number: 12, title: "Payroll for small teams", href: "/sites/s1/tickets/t1" }],
      ctx,
    );
    expect(m.subject).toBe("1 article ready to publish");
    expect(m.html).toContain("/api/mail/click/tok-123");
    expect(m.text).toContain("#12 Payroll for small teams");
    expect(m.text).toContain("Publish these on your website");
    expect(m.text).not.toContain("undefined");
  });

  it("the AI answers report states the rate, the change, and links each site back to its prompts", () => {
    const prompts = [prompt("p1", "best payroll software", 900)];
    const checks = [check("p1", 1, { mentioned: true }), check("p1", 9)];
    const s = summarizeAiAnswers(checks, prompts, NOW);
    const m = renderAiAnswersEmail([{ id: "s1", name: "Acme", href: "/sites/s1/insights", summary: s }], ctx);
    expect(m.subject).toBe("Acme: named or cited in 100% of AI answers this week");
    expect(m.text).toContain("Mention rate is the share");
    expect(m.text).toContain("Last week: 0%");
    expect(m.html).toContain("/api/mail/click/tok-123");
    expect(m.text).not.toContain("undefined");
  });

  it("the impact email shows Google clicks and says when Search Console is not connected", () => {
    const item = {
      id: "t1",
      number: 3,
      title: "Payroll guide",
      href: "/sites/s1/tickets/t1",
      liveAt: new Date("2026-11-01T00:00:00Z"),
      clicks: 14,
      prevClicks: 10,
      aiShowing: 1,
      aiChecked: 2,
    };
    const connected = renderImpactEmail(
      [{ id: "s1", name: "Acme", href: "/sites/s1/impact", searchConnected: true, clicks: 14, prevClicks: 10, items: [item] }],
      ctx,
    );
    expect(connected.subject).toBe("Your articles brought 14 clicks from Google this week");
    expect(connected.text).toContain("up 40% on last week");
    expect(connected.text).toContain("1 of 2 prompts");

    const notConnected = renderImpactEmail(
      [{ id: "s1", name: "Acme", href: "/sites/s1/impact", searchConnected: false, clicks: null, prevClicks: null, items: [{ ...item, clicks: null, prevClicks: null, aiChecked: 0 }] }],
      ctx,
    );
    expect(notConnected.text).toContain("Search Console is not connected");
    expect(notConnected.text).toContain("Not checked yet");
  });
});
