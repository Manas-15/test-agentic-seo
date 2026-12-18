import { overlappingPages } from "@/lib/agents/content-context";

const rows = [
  { url: "https://www.example.com/blog/track-generative-engine-optimization", path: "/blog/track-generative-engine-optimization", title: "Track generative engine optimization" },
  { url: "https://www.example.com/blog/unrelated", path: "/blog/unrelated", title: "Something else" },
];
const deleted: string[] = [];
const ctx = {
  site: { id: "s1" },
  db: {
    select: () => ({ from: () => ({ where: async () => rows }) }),
    delete: () => ({ where: async () => void deleted.push("row") }),
  },
} as never;
const ticket = { keyword: "how to track generative engine optimization", targetUrl: null } as never;
const answer = (status: number) => {
  global.fetch = jest.fn(async () => new Response("", { status })) as never;
};

describe("overlappingPages", () => {
  beforeEach(() => (deleted.length = 0));
  it("reports a similar page that is still live", async () => {
    answer(200);
    const out = await overlappingPages(ctx, ticket);
    expect(out.map((o) => o.url)).toEqual(["https://www.example.com/blog/track-generative-engine-optimization"]);
    expect(deleted).toHaveLength(0);
  });
  it("ignores, and forgets, a similar page that no longer exists", async () => {
    answer(404);
    expect(await overlappingPages(ctx, ticket)).toEqual([]);
    expect(deleted).toHaveLength(1);
  });
  it("still counts a page it could not reach", async () => {
    global.fetch = jest.fn(async () => {
      throw new Error("network");
    }) as never;
    expect(await overlappingPages(ctx, ticket)).toHaveLength(1);
  });
});
