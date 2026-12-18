"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui";
import { saveGithubPageFileAction } from "@/app/actions";

/**
 * "Repo file" for a page ticket: which Markdown file in the customer's repo holds this page's copy. The pull request
 * writes to this file, so it is set once per page.
 */
export function PageFileMapping({ siteId, targetUrl, initial }: { siteId: string; targetUrl: string; initial: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [saved, setSaved] = useState<string>(initial ?? "");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setMessage(null);
    startTransition(async () => {
      try {
        await saveGithubPageFileAction(siteId, targetUrl, value);
        setSaved(value.trim());
        setValue(value.trim());
        setMessage({ tone: "ok", text: value.trim() ? "Saved." : "Cleared." });
      } catch (e) {
        setMessage({ tone: "error", text: (e as Error).message });
      }
    });
  }

  return (
    <div className="rounded-lg border px-3 py-3">
      <p className="text-sm font-medium text-gray-700">Repo file for this page</p>
      <p className="mt-1 text-xs text-muted-foreground">
        The file in your repo that holds this page&apos;s copy, for example <code>content/pages/pricing.md</code>. Pull requests update this file only.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Repo file path"
          className="min-w-[260px] flex-1"
          placeholder="content/pages/pricing.md"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={pending}
        />
        <Button size="sm" onClick={save} disabled={pending || value.trim() === saved}>
          {pending ? "Saving..." : "Save file"}
        </Button>
      </div>
      {message && (
        <p className={message.tone === "ok" ? "mt-2 text-xs text-green-700" : "mt-2 text-xs text-red-700"}>{message.text}</p>
      )}
    </div>
  );
}
