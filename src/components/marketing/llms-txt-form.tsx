"use client";

import { useMemo, useState } from "react";

type Line = { section: string; title: string; url: string; note: string };

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";

/** Parses "Section | Title | URL | Note" lines. Lines without a valid https URL are reported, not used. */
function parsePages(text: string) {
  const lines: Line[] = [];
  const problems: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const [section = "", title = "", url = "", ...rest] = trimmed.split("|").map((p) => p.trim());
    const valid = /^https:\/\/\S+$/.test(url);
    if (!title || !valid) {
      problems.push(trimmed);
      continue;
    }
    lines.push({ section: section || "Pages", title, url, note: rest.join(" | ") });
  }
  return { lines, problems };
}

/** Builds the llms.txt text in the layout described at llmstxt.org. */
export function buildLlmsTxt(name: string, summary: string, lines: Line[]) {
  const out = [`# ${name}`, "", `> ${summary}`, ""];
  const sections = new Map<string, Line[]>();
  for (const l of lines) sections.set(l.section, [...(sections.get(l.section) ?? []), l]);
  for (const [section, items] of sections) {
    out.push(`## ${section}`, "");
    for (const i of items) out.push(`- [${i.title}](${i.url})${i.note ? `: ${i.note}` : ""}`);
    out.push("");
  }
  return out.join("\n");
}

/** Builds an llms.txt file from the lines a visitor types. Nothing is sent to the server. */
export function LlmsTxtForm() {
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [pages, setPages] = useState("");
  const [copied, setCopied] = useState(false);

  const { lines, problems } = useMemo(() => parsePages(pages), [pages]);
  const ready = name.trim() && summary.trim() && lines.length > 0;
  const output = ready ? buildLlmsTxt(name.trim(), summary.trim(), lines) : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">
          Business or site name
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Example Co" />
        </label>
        <label className="block text-sm font-medium">
          One-sentence summary
          <input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className={inputClass}
            placeholder="We make invoicing software for small clinics."
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Your key pages, one per line
        <textarea
          value={pages}
          onChange={(e) => setPages(e.target.value)}
          rows={8}
          className={`${inputClass} font-mono text-xs`}
          placeholder={"Product | Pricing | https://example.com/pricing | Plans and limits\nHelp | Setup guide | https://example.com/docs/setup | Step-by-step first run"}
        />
        <span className="mt-1 block text-xs font-normal text-gray-500">
          Format: Section | Page title | https address | Short note (note is optional). Use only pages you want AI tools to read first.
        </span>
      </label>

      {problems.length > 0 && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          These lines were skipped. Each needs a page title and an https address: {problems.map((p) => `"${p}"`).join(", ")}
        </p>
      )}

      {output && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-900">Your llms.txt</h2>
            <button type="button" onClick={copy} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50">
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-gray-950 p-4 text-xs leading-relaxed text-gray-100">{output}</pre>
          <p className="text-xs text-gray-500">
            Save this file as llms.txt at the root of your domain, so it opens at yourdomain.com/llms.txt. Not every AI tool reads this file yet, so keep your
            normal pages and sitemap up to date too.
          </p>
        </div>
      )}
    </div>
  );
}
