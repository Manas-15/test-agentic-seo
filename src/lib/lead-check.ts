// Checks the name and email a visitor gives before a free AI visibility check runs. Pure functions with no Node
// modules, so the form (browser) and the server action use the same rules.

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "10minutemail.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "trashmail.com",
  "throwawaymail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
  "fakeinbox.com",
  "maildrop.cc",
  "mailnesia.com",
  "example.com",
  "example.org",
  "test.com",
]);

// Placeholder names people type to get past a form: abc@, test@, asdf@ and so on.
const PLACEHOLDER_LOCAL = new Set(["abc", "abcd", "test", "testing", "tester", "asdf", "qwerty", "xyz", "xxx", "aaa", "fake", "none", "null", "user", "example", "sample", "demo", "temp", "nobody", "noreply"]);
const KEYBOARD_RUNS = ["qwer", "asdf", "zxcv", "1234", "abcd", "wxyz", "xyz"];

export function cleanEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Returns a reason the email is not accepted, or null when it looks like a real mailbox. */
export function emailProblem(raw: string): string | null {
  const email = cleanEmail(raw);
  if (!email) return "Enter your email address.";
  if (email.length > 254) return "Enter a valid email address.";
  const m = email.match(/^([a-z0-9][a-z0-9._+-]*)@([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})$/);
  if (!m) return "Enter a valid email address.";
  const [, local, domain] = m;

  if (DISPOSABLE_DOMAINS.has(domain)) return "Use a work or personal email address, not a temporary one.";
  if (PLACEHOLDER_LOCAL.has(local)) return "Enter valid email address.";
  if (local.length < 4) return "Enter valid email address.";
  if (/^(.)\1+$/.test(local)) return "Enter valid email address.";
  if (KEYBOARD_RUNS.some((run) => local.includes(run))) return "Enter valid email address.";
  // Long strings with no vowel (xkqzvbtr) are almost always random.
  const letters = local.replace(/[^a-z]/g, "");
  if (letters.length >= 6 && !/[aeiouy]/.test(letters)) return "Enter valid email address.";
  return null;
}

/** Returns a reason the first name is not accepted, or null. */
export function firstNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (!name) return "Enter your first name.";
  if (name.length > 80) return "Your first name is too long.";
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(name)) return "Enter your first name, letters only.";
  if (name.replace(/[^\p{L}]/gu, "").length < 2) return "Enter your first name.";
  return null;
}

/** The bare host a visitor typed (example.com, www.example.com and https://example.com/page all give example.com), or null. */
export function hostOf(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    const host = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).hostname.toLowerCase();
    if (!host.includes(".")) return null;
    return host.replace(/^www\./, "");
  } catch {
    return null;
  }
}
