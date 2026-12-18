import "server-only";
import type { Db } from "@/db";
import type { EmailSend } from "@/db/schema";
import type { MailMessage } from "@/lib/email";
import { aiAnswerReports, impactReports, readyItems } from "./data";
import { renderAiAnswersEmail, renderImpactEmail, renderReadyEmail } from "./render";

/**
 * Builds the email for one queued content row, from the data as it is at send time. Returns null when there is
 * nothing to report, so the row is skipped rather than sent empty.
 */
export async function buildContentEmail(db: Db, row: EmailSend, to: string, now = new Date()): Promise<MailMessage | null> {
  const ctx = { to, token: row.token };
  switch (row.kind) {
    case "ready": {
      const items = await readyItems(db, row.userId);
      return items.length ? renderReadyEmail(items, ctx) : null;
    }
    case "ai-answers": {
      const reports = await aiAnswerReports(db, row.userId, now);
      return reports.length ? renderAiAnswersEmail(reports, ctx) : null;
    }
    case "impact": {
      const reports = await impactReports(db, row.userId);
      return reports.length ? renderImpactEmail(reports, ctx) : null;
    }
    default:
      return null;
  }
}
