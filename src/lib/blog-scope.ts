import "server-only";
import { isPageUrl } from "@/lib/agents/content-context";

// Phase 1 rule: the tool creates and writes blog articles, listicles and alternatives pages only.
// A page is any address outside /blog/ and /alternatives/, and a landing page ticket is always a page.
export const PHASE_1_MESSAGE = "Only blog articles and alternatives pages can be created for now. Other page changes come in a later phase.";

export function isBlogTicket(type: string | null | undefined, targetUrl?: string | null): boolean {
  if (type === "landing_page") return false;
  return !isPageUrl(targetUrl);
}
