// Admin emails from ADMIN_EMAILS. Kept apart from auth.ts so background jobs can use it
// without loading Next.js request code.

/** Admin emails from ADMIN_EMAILS (comma separated), lowercased. */
export function adminEmailList() {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}
