import { addProductImage } from "@/lib/agents/writer";

const lib = [
  { id: "11111111-1111-1111-1111-111111111111", alt: "Billing settings", description: null },
  { id: "22222222-2222-2222-2222-222222222222", alt: "AgenticSEO pricing plans", description: "pricing page" },
];
const body = "## TL;DR\n\nAcme helps teams.\n\n## Pricing\n\nAcme costs $10.\n\n## FAQ\n\nQ?";

describe("addProductImage", () => {
  it("adds the best matching library image after the first section", () => {
    const out = addProductImage(body, lib, true, "Acme", "Acme pricing plans");
    expect(out).toContain("![AgenticSEO pricing plans](asset:22222222-2222-2222-2222-222222222222)");
    expect(out.indexOf("![")).toBeGreaterThan(out.indexOf("Acme helps teams."));
    expect(out.indexOf("![")).toBeLessThan(out.indexOf("## Pricing"));
  });
  it("leaves the draft alone when it is not needed, has no library, already uses one, or is not about the product", () => {
    expect(addProductImage(body, lib, false, "Acme", "t")).toBe(body);
    expect(addProductImage(body, [], true, "Acme", "t")).toBe(body);
    const has = `${body}\n\n![x](asset:11111111-1111-1111-1111-111111111111)`;
    expect(addProductImage(has, lib, true, "Acme", "t")).toBe(has);
    expect(addProductImage("## A\n\nText.\n\n## B\n\nMore.", lib, true, "Acme", "t")).toBe("## A\n\nText.\n\n## B\n\nMore.");
  });
});
