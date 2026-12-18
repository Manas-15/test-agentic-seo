import { Marked } from "marked";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * Markdown to HTML for article bodies. Raw HTML written in the Markdown (which an AI writer may copy from web pages)
 * is shown as text, not run: a reviewer's browser must never execute script from an article.
 */
const safeMarked = new Marked({
  gfm: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
  },
});

/** Replaces asset:ID image sources using the given resolver. */
export function resolveAssets(markdown: string, resolve: (assetId: string) => string): string {
  return markdown.replace(/\]\(asset:([a-zA-Z0-9-]+)\)/g, (_m, id) => `](${resolve(id)})`);
}

export function markdownToHtml(markdown: string): string {
  return safeMarked.parse(markdown, { async: false }) as string;
}

export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function publicAssetUrl(assetId: string): string {
  return `${appUrl()}/api/assets/${assetId}`;
}
