// Retry rules for AI provider calls. Pure code (no server-only), so it can be tested on its own.

/** A provider answered with an HTTP error. `retryAfterMs` comes from the Retry-After header when the provider sent one. */
export class LlmHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "LlmHttpError";
  }
}

/** Rate limits, overload and server-side failures are worth another try. Bad keys, bad requests and refusals are not. */
const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);
const NETWORK_CODE = /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|EPIPE|UND_ERR|fetch failed|socket hang up|network/i;

export function isRetryable(error: unknown): boolean {
  if (error instanceof LlmHttpError) return RETRYABLE_STATUS.has(error.status);
  if (error instanceof Error) {
    if (error.name === "AbortError") return false;
    if (error.name === "TimeoutError") return true;
    const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code ?? "";
    return NETWORK_CODE.test(`${code} ${error.message}`);
  }
  return false;
}

/** Parses a Retry-After header: seconds, or an HTTP date. Returns milliseconds, or undefined. */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

const MAX_WAIT_MS = 60_000;

/** Wait before retry number `attempt` (1 = the first retry): 2s, 4s, 8s with a little jitter, or what the provider asked for. Never over a minute. */
export function retryDelayMs(attempt: number, retryAfterMs?: number, random = Math.random): number {
  const backoff = 2000 * 2 ** (attempt - 1) * (0.8 + random() * 0.4);
  return Math.min(MAX_WAIT_MS, Math.max(backoff, retryAfterMs ?? 0));
}

/** Words for the person when the provider keeps failing after every try. */
export function exhaustedMessage(error: unknown, tries: number): string {
  const status = error instanceof LlmHttpError ? error.status : 0;
  const why = status === 429 ? "is rate limiting requests" : status === 529 || status === 503 ? "is overloaded" : "is not answering";
  return `The AI provider ${why}. We tried ${tries} times. Wait a few minutes and run it again. ${error instanceof Error ? `(${error.message})` : ""}`.trim();
}

export type RetryOptions = {
  /** Total tries including the first. */
  attempts?: number;
  /** Called before each wait, for the job log. */
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void;
  /** Replaceable in tests. Must reject when `signal` aborts. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
};

export const sleepAbortable = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error("aborted"));
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal?.reason ?? new Error("aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

/** Runs `fn`, retrying temporary failures with backoff. A stop (abort) is never retried and ends the wait at once. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const attempts = opts.attempts ?? 4;
  const sleep = opts.sleep ?? sleepAbortable;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (opts.signal?.aborted || attempt >= attempts || !isRetryable(error)) {
        if (attempt > 1 && isRetryable(error) && !opts.signal?.aborted) throw new Error(exhaustedMessage(error, attempt));
        throw error;
      }
      const delayMs = retryDelayMs(attempt, error instanceof LlmHttpError ? error.retryAfterMs : undefined);
      opts.onRetry?.({ attempt, delayMs, error });
      await sleep(delayMs, opts.signal);
    }
  }
}
