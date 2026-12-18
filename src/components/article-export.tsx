"use client";

import { useState } from "react";
import { Check, ChevronDown, Copy, Download, Eye, FileText, GitPullRequest } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * One menu for every way to take an article out of AgenticSEO. The words say what each choice is for, so a person
 * who does not know HTML or Markdown still picks the right one.
 */
export function ArticleExport({
  articleId,
  slug,
  markdown,
  github,
}: {
  articleId: string;
  slug: string;
  markdown: string;
  /** The pull request option is always shown. It is disabled when repo is null (GitHub not connected, or no single repo picked). */
  /** `openPr` is the pull request already open for this ticket, if any: the button then adds a commit to it. */
  github: { repo: string | null; settingsHref: string; openPullRequest: () => Promise<string>; openPr?: { number: number } | null };
}) {
  const [copied, setCopied] = useState<"" | "html" | "md">("");
  const [failed, setFailed] = useState(false);
  const [prState, setPrState] = useState<"" | "working" | "error">("");
  const [prError, setPrError] = useState("");

  async function createPullRequest() {
    if (!github.repo) return;
    setPrState("working");
    setPrError("");
    try {
      const url = await github.openPullRequest();
      setPrState("");
      window.open(url, "_blank", "noreferrer");
    } catch (e) {
      setPrState("error");
      setPrError((e as Error).message);
    }
  }

  async function copy(kind: "html" | "md") {
    setFailed(false);
    try {
      let text = markdown;
      if (kind === "html") {
        const res = await fetch(`/api/articles/${articleId}/download?format=html`);
        if (!res.ok) throw new Error(String(res.status));
        const page = await res.text();
        // Copy only the body, so it pastes cleanly into a website editor: no <html> or <head>, and no <h1>, since the
        // editor shows the title in its own field.
        const match = page.match(/<article>([\s\S]*)<\/article>/);
        text = (match ? match[1] : page).replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/i, "");
      }
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="default">
            <Copy /> Copy or download <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Paste into your website</DropdownMenuLabel>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); void copy("html"); }}>
            {copied === "html" ? <Check /> : <Copy />}
            <span className="flex flex-col">
              <span>{copied === "html" ? "Copied" : "Copy for my website editor"}</span>
              <span className="text-xs text-muted-foreground">Works in WordPress, Webflow, Wix and most editors</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); void copy("md"); }}>
            {copied === "md" ? <Check /> : <FileText />}
            <span className="flex flex-col">
              <span>{copied === "md" ? "Copied" : "Copy as Markdown"}</span>
              <span className="text-xs text-muted-foreground">For Notion, GitHub and developer tools</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Send to GitHub</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={(e) => { e.preventDefault(); void createPullRequest(); }}
            disabled={!github.repo || prState === "working"}
          >
            <GitPullRequest />
            <span className="flex flex-col">
              <span>
                {prState === "working"
                  ? github.openPr ? "Updating pull request..." : "Creating pull request..."
                  : github.repo
                    ? github.openPr ? `Update PR #${github.openPr.number} on ${github.repo}` : `Create PR on ${github.repo}`
                    : "Create PR on GitHub"}
              </span>
              <span className="text-xs text-muted-foreground">
                {github.repo
                  ? github.openPr ? "Adds a commit to the open pull request. Nothing changes until you merge it." : "Adds the article as a new file for review. Nothing changes until you merge it."
                  : "Connect GitHub and pick one repository."}
              </span>
            </span>
          </DropdownMenuItem>
          {!github.repo && (
            // Outside the disabled item on purpose: disabled menu items ignore clicks.
            <a href={github.settingsHref} className="mx-2 mb-1 block rounded-sm px-2 py-1 text-xs text-primary underline underline-offset-2 hover:bg-accent">
              Open Settings &gt; Integrations
            </a>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Save a file</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href={`/api/articles/${articleId}/download?format=html`} download={`${slug}.html`}>
              <Download /> Download web page (.html)
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/api/articles/${articleId}/download?format=md`} download={`${slug}.md`}>
              <Download /> Download text file (.md)
            </a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={`/preview/articles/${articleId}`} target="_blank" rel="noreferrer">
              <Eye /> See how it will look
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {failed && <span className="text-sm text-destructive">Could not copy. Use a download instead.</span>}
      {prState === "error" && <span className="text-sm text-destructive">{prError}</span>}
    </div>
  );
}
