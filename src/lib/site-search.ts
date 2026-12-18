import "server-only";
import { getAlternatives, getDocs, getLegalPages } from "@/lib/content";
import { loadPosts } from "@/lib/blog/store";
import type { SearchEntry } from "@/components/marketing/site-search";

/**
 * Titles and descriptions of the public pages, for the search box (Ctrl+K). Built on the server.
 * Only the title, description and link are sent to the browser, never the page text.
 */
export async function searchIndex(): Promise<SearchEntry[]> {
  const product: SearchEntry[] = [
    { title: "How it works", description: "The weekly loop: research, write, check, publish, measure again.", href: "/#how", group: "Product" },
    { title: "Pricing", description: "The Free, Starter and Pro plans. The AI is included in every plan.", href: "/pricing", group: "Product" },
    { title: "Join the waitlist", description: "Create an account and set up your first site.", href: "/waitlist", group: "Product" },
    { title: "Log in", description: "Sign in with a six-digit code sent to your email.", href: "/login", group: "Product" },
    { title: "Contact support", description: "Ask a question, send feedback, or request a feature.", href: "/support", group: "Product" },
  ];
  return [
    ...product,
    ...getDocs().map((d) => ({ title: d.meta.title, description: d.meta.description, href: d.href, group: "Docs" })),
    ...(await loadPosts()).map((p) => ({ title: p.meta.title, description: p.meta.description, href: `/blog/${p.slug}`, group: "Blog", keywords: [p.meta.keyword, ...p.meta.tags].filter(Boolean).join(" ") })),
    ...getAlternatives().map((a) => ({ title: a.meta.title, description: a.meta.description, href: `/alternatives/${a.slug}`, group: "Compare" })),
    ...getLegalPages().map((l) => ({ title: l.meta.title, description: l.meta.description, href: `/legal/${l.slug}`, group: "Legal" })),
  ];
}
