"use server";

import { headers } from "next/headers";
import { getDb } from "@/db";
import { createLlm } from "@/lib/llm";
import { loadPlatformAi } from "@/lib/platform-ai";
import { defaultSiteConfig } from "@/lib/site-config";

// Public, free finder. One AI call per run, paid from the platform key, so each visitor is capped.
const PER_DAY = 3;
const DAY = 24 * 3600_000;
const hits = new Map<string, { count: number; resetAt: number }>();

export type QuestionsState = {
  error?: string;
  questions?: string[];
} | null;

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** True while this visitor is under the daily cap. Counts the attempt. */
function underCap(ip: string, now = Date.now()) {
  const cur = hits.get(ip);
  if (!cur || now > cur.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + DAY });
    return true;
  }
  if (cur.count >= PER_DAY) return false;
  cur.count += 1;
  return true;
}

export async function findBuyerQuestionsAction(_: QuestionsState, fd: FormData): Promise<QuestionsState> {
  const product = text(fd, "product").slice(0, 400);
  const website = text(fd, "website").slice(0, 200);
  if (product.length < 15) return { error: "Describe what you sell in a sentence or two." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!underCap(ip)) return { error: `You have used the free finder ${PER_DAY} times today. Try again tomorrow.` };

  const db = await getDb();
  const ai = await loadPlatformAi(db);
  if (!ai?.keys.llmApiKey) return { error: "The question finder is not set up yet. Try again later." };

  const config = { ...defaultSiteConfig(), llm: ai.llm };
  const out = await createLlm(config, { llmApiKey: ai.keys.llmApiKey }).text({
    system:
      "You help small business owners find the questions buyers type into ChatGPT or Google. Write questions a buyer would ask, in plain English. Do not write the business name as a brand you invented. Output exactly 8 lines, one question per line, with no numbering and no other text.",
    prompt: `What the business sells: ${product}\nWebsite (for context only): ${website || "not given"}\n\nMix these patterns: best [tool type] for [job], alternatives to [competitor], is [competitor] worth it, how do I [task], what is the cheapest [tool type] for a small team.`,
    maxTokens: 800,
    effort: "low",
  });

  const questions = [...new Set(out.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()))]
    .filter((q) => q.length >= 10 && q.length <= 200)
    .slice(0, 8);
  if (questions.length === 0) return { error: "The finder could not write questions for that description. Add more detail and try again." };
  return { questions };
}
