import { floorAssetsScore } from "@/lib/agents/qa";

const scores = { assets: 3, seo: 4 };
const pass = (id: string) => ({ id, passed: true });

describe("floorAssetsScore", () => {
  it("lifts assets to 4 when the image, alt and CTA checks pass", () => {
    expect(floorAssetsScore(scores, [pass("images"), pass("image_alt"), pass("cta")]).assets).toBe(4);
  });
  it("keeps the reviewer score when an asset check failed", () => {
    expect(floorAssetsScore(scores, [pass("images"), { id: "cta", passed: false }]).assets).toBe(3);
  });
  it("never lowers a higher score and ignores other checks", () => {
    expect(floorAssetsScore({ assets: 5 }, [pass("images")]).assets).toBe(5);
    expect(floorAssetsScore(scores, [{ id: "word_count", passed: false }]).assets).toBe(4);
  });
});
