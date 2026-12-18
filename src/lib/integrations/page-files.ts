// Page-to-file mapping for the GitHub pull request flow (docs/publishing-page-changes-scope.md, section 3.6, option A).
// A page's copy lives in a content file in the customer's repo, e.g. content/pages/pricing.md. The page's code reads
// that file. These helpers are pure so they can be tested without GitHub or the database.

export const PAGE_CONTENT_DIRS = ["content/pages/", "src/content/pages/"] as const;

/** The key a page is stored under: its address path, lowercase, no trailing slash (the home page is "/"). */
export function pagePathKey(targetUrl: string): string | null {
  try {
    const path = new URL(targetUrl, "https://site.invalid").pathname.toLowerCase().replace(/\/+$/, "");
    return path === "" ? "/" : path;
  } catch {
    return null;
  }
}

/**
 * True when `path` is a Markdown file inside a page content folder, with no way to leave it.
 * We never write anywhere else in the customer's repo through this flow.
 */
export function isSafePageFilePath(path: string): boolean {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) return false;
  if (!path.endsWith(".md")) return false;
  return PAGE_CONTENT_DIRS.some((dir) => path.startsWith(dir) && path.length > dir.length + ".md".length);
}

/** The mapping for one page, or null when none is set. */
export function pageFileFor(mapping: Record<string, string> | undefined, targetUrl: string): string | null {
  const key = pagePathKey(targetUrl);
  if (!key || !mapping) return null;
  return mapping[key] ?? null;
}

/** Returns a new mapping with one page set (or removed, when filePath is empty). */
export function withPageFile(mapping: Record<string, string> | undefined, targetUrl: string, filePath: string): Record<string, string> {
  const key = pagePathKey(targetUrl);
  if (!key) throw new Error("That page address is not valid.");
  const next = { ...(mapping ?? {}) };
  if (filePath) next[key] = filePath;
  else delete next[key];
  return next;
}

/** Quotes a front matter value so YAML reads it back exactly. */
function yamlString(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, " ").trim());
}

/**
 * The content file for a page: front matter (title, metaTitle, description) and the body. The customer's page code
 * reads these fields; see docs/customer-note-page-content-setup.md.
 */
export function pageContentMarkdown(a: { title: string; metaTitle: string; metaDescription: string; bodyMarkdown: string }): string {
  return [
    "---",
    `title: ${yamlString(a.title)}`,
    `metaTitle: ${yamlString(a.metaTitle || a.title)}`,
    `description: ${yamlString(a.metaDescription)}`,
    "---",
    "",
    a.bodyMarkdown.trim(),
    "",
  ].join("\n");
}

/** Reads the front matter of a page content file back into its fields. Used by tests and to check a file before a PR. */
export function parsePageContentMarkdown(text: string): { title: string; metaTitle: string; description: string; body: string } | null {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  const field = (name: string) => {
    const line = m[1].split("\n").find((l) => l.startsWith(`${name}:`));
    if (!line) return "";
    try {
      return String(JSON.parse(line.slice(name.length + 1).trim()));
    } catch {
      return "";
    }
  };
  return { title: field("title"), metaTitle: field("metaTitle"), description: field("description"), body: m[2].trim() };
}
