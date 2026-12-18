import { isBlogTicket } from "@/lib/blog-scope";

describe("Phase 1: blog tickets only", () => {
  it("allows articles and listicles with no address or a /blog/ address", () => {
    expect(isBlogTicket("new_content", null)).toBe(true);
    expect(isBlogTicket("new_content", "https://wakeupsales.com/blog/best-alarm-apps")).toBe(true);
    expect(isBlogTicket("refresh", "https://wakeupsales.com/blog/")).toBe(true);
    expect(isBlogTicket("comparison", "https://wakeupsales.com/blog/alternatives-to-jasper")).toBe(true);
  });
  it("blocks page addresses and landing page tickets", () => {
    expect(isBlogTicket("refresh", "https://wakeupsales.com/pricing")).toBe(false);
    expect(isBlogTicket("snippet", "https://wakeupsales.com/features/alarms")).toBe(false);
    expect(isBlogTicket("landing_page", null)).toBe(false);
  });
});
