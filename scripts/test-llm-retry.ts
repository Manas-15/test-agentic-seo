// Unit tests for AI call retries. Run: npm run test:llm-retry
import assert from "node:assert/strict";
import { LlmHttpError, isRetryable, parseRetryAfter, retryDelayMs, withRetry } from "../src/lib/llm-retry";

async function main() {
  assert.equal(isRetryable(new LlmHttpError("x", 429)), true);
  assert.equal(isRetryable(new LlmHttpError("x", 529)), true);
  assert.equal(isRetryable(new LlmHttpError("x", 503)), true);
  assert.equal(isRetryable(new LlmHttpError("x", 401)), false, "a bad key is not retried");
  assert.equal(isRetryable(new LlmHttpError("x", 400)), false);
  assert.equal(isRetryable(new TypeError("fetch failed")), true);
  assert.equal(isRetryable(Object.assign(new Error("boom"), { code: "ECONNRESET" })), true);
  assert.equal(isRetryable(Object.assign(new Error("aborted"), { name: "AbortError" })), false);
  assert.equal(isRetryable(new Error("The model declined the request")), false);

  assert.equal(parseRetryAfter("7"), 7000);
  assert.equal(parseRetryAfter("Wed, 21 Oct 2026 07:28:10 GMT", Date.parse("Wed, 21 Oct 2026 07:28:00 GMT")), 10_000);
  assert.equal(parseRetryAfter(null), undefined);
  assert.equal(parseRetryAfter("soon"), undefined);

  const mid = () => 0.5; // jitter factor 1.0
  assert.equal(retryDelayMs(1, undefined, mid), 2000);
  assert.equal(retryDelayMs(2, undefined, mid), 4000);
  assert.equal(retryDelayMs(3, undefined, mid), 8000);
  assert.equal(retryDelayMs(1, 15_000, mid), 15_000, "the provider's Retry-After wins when longer");
  assert.equal(retryDelayMs(1, 600_000, mid), 60_000, "never waits more than a minute");

  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);

  // Succeeds on the third try.
  let n = 0;
  const ok = await withRetry(async () => {
    if (++n < 3) throw new LlmHttpError("busy", 429);
    return "done";
  }, { sleep });
  assert.equal(ok, "done");
  assert.equal(n, 3);
  assert.equal(waits.length, 2);

  // A bad key fails at once.
  n = 0;
  await assert.rejects(() => withRetry(async () => { n++; throw new LlmHttpError("bad key", 401); }, { sleep }), /bad key/);
  assert.equal(n, 1);

  // Keeps failing: stops after the set tries, with a message for the person.
  n = 0;
  await assert.rejects(() => withRetry(async () => { n++; throw new LlmHttpError("slow down", 429); }, { attempts: 3, sleep }), /rate limiting requests\. We tried 3 times/);
  assert.equal(n, 3);

  // A stopped job is not retried.
  const ctl = new AbortController();
  n = 0;
  await assert.rejects(() => withRetry(async () => { n++; ctl.abort(); throw new LlmHttpError("busy", 503); }, { sleep, signal: ctl.signal }));
  assert.equal(n, 1);

  console.log("LLM RETRY PASS");
}
main();
