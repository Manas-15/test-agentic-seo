import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import { MARKETING_URL } from "@/lib/company";
import { ChangelogView, type Release, type Group } from "./changelog-view";

export const metadata: Metadata = {
  title: "Changelog",
  description: "What changed in AgenticSEO, release by release.",
  alternates: { canonical: "/changelog" },
};

// Reads CHANGELOG.md (kept up to date by `npm run changelog`) and turns it into release blocks.
// The commit hash after each entry is dropped here, so the public page shows only the wording.
function loadReleases(): Release[] {
  const raw = readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8").replace(/\r\n/g, "\n");
  const releases: Release[] = [];
  let release: Release | null = null;
  let group: Group | null = null;

  for (const line of raw.split("\n")) {
    const heading = line.match(/^## \[(.+?)\](?: - (\d{4}-\d{2}-\d{2}))?/);
    if (heading) {
      release = { version: heading[1], date: heading[2] ?? "", groups: [] };
      releases.push(release);
      group = null;
      continue;
    }
    const sub = line.match(/^### (.+)/);
    if (sub && release) {
      group = { name: sub[1], entries: [] };
      release.groups.push(group);
      continue;
    }
    const item = line.match(/^- (.+?)(?: \([0-9a-f]{7,40}\))?$/);
    if (item && group) group.entries.push({ text: item[1] });
  }
  return releases.filter((r) => r.groups.some((g) => g.entries.length > 0));
}

// Plain Markdown of the page for "Copy page": the file without commit hashes or the release markers.
function toMarkdown(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/<!--.*?-->\n?/g, "")
    .replace(/ \([0-9a-f]{7,40}\)$/gm, "")
    .replace(/\]\((\/[^)\s]*)\)/g, `](${MARKETING_URL}$1)`)
    .trim();
}

export default function ChangelogPage() {
  const raw = readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8");
  return (
    <Suspense>
      <ChangelogView releases={loadReleases()} markdown={toMarkdown(raw)} pageUrl={`${MARKETING_URL}/changelog`} />
    </Suspense>
  );
}
