import { onSiteOrigin } from "@/lib/site-url";

describe("onSiteOrigin", () => {
  const site = "https://www.agenticseo.tools";
  it("moves a localhost page onto the site's address", () => {
    expect(onSiteOrigin(site, "http://localhost:3000/pricing")).toBe("https://www.agenticseo.tools/pricing");
    expect(onSiteOrigin(site, "http://127.0.0.1:3000/alternatives/otterly?x=1")).toBe("https://www.agenticseo.tools/alternatives/otterly?x=1");
  });
  it("leaves real addresses and empty values alone", () => {
    expect(onSiteOrigin(site, "https://www.agenticseo.tools/blog")).toBe("https://www.agenticseo.tools/blog");
    expect(onSiteOrigin(site, "https://other.com/x")).toBe("https://other.com/x");
    expect(onSiteOrigin(site, null)).toBeNull();
  });
  it("does nothing when the site itself is on localhost", () => {
    expect(onSiteOrigin("http://localhost:3000", "http://localhost:3000/pricing")).toBe("http://localhost:3000/pricing");
  });
});
