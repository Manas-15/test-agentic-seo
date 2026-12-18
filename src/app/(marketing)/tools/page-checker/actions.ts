"use server";

import { runChecks, type CheckResult } from "@/lib/qa/checks";

// Public, free checker. Runs only the code checks: no AI call, no account, nothing saved.
const MAX_BODY = 40_000;
const BANNED = "delve, unlock, harness, game-changer, game-changing, seamless, robust, cutting-edge, in today's fast-paced world, let's dive in, ever-evolving, it is important to note, whether you're a".split(", ");

export type CheckerState = {
  error?: string;
  result?: { passed: number; total: number; readingGrade: number; wordCount: number; checks: CheckResult[] };
} | null;

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function checkPageAction(_: CheckerState, fd: FormData): Promise<CheckerState> {
  const title = text(fd, "title").slice(0, 300);
  const keyword = text(fd, "keyword").slice(0, 200);
  const body = text(fd, "body");
  if (!title) return { error: "Enter the page title." };
  if (!keyword) return { error: "Enter the keyword or question the page should answer." };
  if (body.length < 50) return { error: "Paste the page text. It needs at least a few sentences." };
  if (body.length > MAX_BODY) return { error: `The text is too long. Paste up to ${MAX_BODY.toLocaleString("en-US")} characters.` };

  const siteUrl = text(fd, "siteUrl");
  const ctaUrls = text(fd, "ctaUrls")
    .split(/\r?\n|,/)
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 10);

  const { checks, readingGrade, wordCount } = runChecks(
    {
      title,
      metaTitle: text(fd, "metaTitle").slice(0, 300) || title,
      metaDescription: text(fd, "metaDescription").slice(0, 500),
      bodyMarkdown: body,
      keyword,
      isRefresh: false,
    },
    {
      maxReadingGrade: 7,
      banEmDash: true,
      bannedPhrases: BANNED,
      minWords: 900,
      minImages: 0,
      imagesCritical: false,
      ctaUrls,
      siteUrl: siteUrl.startsWith("http") ? siteUrl : "",
    },
  );
  const passed = checks.filter((c) => c.passed).length;
  return { result: { passed, total: checks.length, readingGrade, wordCount, checks } };
}
