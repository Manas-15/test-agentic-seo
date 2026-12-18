import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import type { BatchState, BatchStore } from "@/lib/llm";
import type { AgentContext } from "./context";

type Payload = { batches?: Record<string, BatchState> };

/**
 * Keeps batch progress on the job (jobs.payload.batches). If the job stops while a batch runs,
 * the next run finds the batch id and continues the same batch instead of paying for it again.
 * Without a job (a manual test run), progress is kept in memory only.
 */
export function batchStore(ctx: AgentContext): BatchStore {
  const jobId = ctx.jobId;
  if (!jobId) {
    const memory = new Map<string, BatchState>();
    return {
      get: async (key) => memory.get(key) ?? null,
      set: async (key, state) => void memory.set(key, state),
    };
  }
  return {
    async get(key) {
      const [job] = await ctx.db.select({ payload: schema.jobs.payload }).from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
      return ((job?.payload as Payload | undefined)?.batches ?? {})[key] ?? null;
    },
    async set(key, state) {
      const [job] = await ctx.db.select({ payload: schema.jobs.payload }).from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
      const payload = (job?.payload ?? {}) as Payload & Record<string, unknown>;
      const batches = { ...(payload.batches ?? {}), [key]: state };
      await ctx.db
        .update(schema.jobs)
        .set({ payload: { ...payload, batches } })
        .where(eq(schema.jobs.id, jobId));
    },
  };
}
