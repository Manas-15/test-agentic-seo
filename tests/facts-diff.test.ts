import { cleanFacts, decideFactsUpdate, factLines } from "@/lib/facts-diff";

const before = ["Explore is free for one user.", "Starter costs $19 a month.", "Team costs $99 a month for 5 users.", "DashboardGPT holds no SOC 2 certification."].join("\n");

describe("decideFactsUpdate", () => {
  it("saves a changed list and says what was removed and added", () => {
    const next = ["Explore is free for one user.", "Starter costs $29 a month.", "Team costs $99 a month for 5 users.", "DashboardGPT holds no SOC 2 certification."].join("\n");
    const d = decideFactsUpdate(before, next);
    expect(d.kind).toBe("changed");
    expect(d.removed).toEqual(["Starter costs $19 a month."]);
    expect(d.added).toEqual(["Starter costs $29 a month."]);
  });

  it("changes nothing when the list is the same", () => {
    expect(decideFactsUpdate(before, before + "\n").kind).toBe("same");
  });

  it("does not trust an empty answer", () => {
    expect(decideFactsUpdate(before, "  \n ").kind).toBe("empty");
  });

  it("does not trust a list less than half as long as the saved one", () => {
    expect(decideFactsUpdate(before, "Explore is free for one user.").kind).toBe("shrunk");
  });

  it("cleans bullets and bold marks before comparing", () => {
    expect(cleanFacts("- **Explore** is free.\n* Team is $99.")).toBe("Explore is free.\nTeam is $99.");
    expect(factLines("a\n\n  b  \n")).toEqual(["a", "b"]);
    expect(decideFactsUpdate("Explore is free.\nTeam is $99.", "- Explore is free.\n- Team is $99.").kind).toBe("same");
  });
});
