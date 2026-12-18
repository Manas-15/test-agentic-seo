"use client"

import Link from "next/link"
import type { QaReport } from "@/db/schema"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { NEEDS_YOU } from "@/lib/qa/asks"
import { AREA_GUIDE, guideFor, settingHref, type FixGuide } from "@/lib/qa/guide"
import type { Suggestion } from "@/lib/qa/suggest"
import { CopyButton } from "@/components/forms"
import { queueFix } from "@/lib/qa/draft-queue"

const AREA_LABEL: Record<string, string> = {
  intent: "Search intent",
  structure: "Structure",
  voice: "Human voice",
  seo: "SEO",
  accuracy: "Accuracy",
  sources: "Sources",
  assets: "Images, CTA, schema",
  readiness: "Ready to publish",
}

type Check = QaReport["checks"][number]

/** One fix card: what failed, why it matters, the steps, and the setting that controls it. */
function FixCard({ title, found, guide, siteId, tone, suggestion, writerFixes }: { title: string; found?: string; guide: FixGuide; siteId: string; tone: "critical" | "improve"; suggestion?: Suggestion; writerFixes?: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${tone === "critical" ? "border-red-200 bg-red-50/50" : "border-amber-200 bg-amber-50/40"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={tone === "critical" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}>{tone === "critical" ? "Must fix" : "Improve"}</Badge>
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <p className="mt-2 text-xs text-gray-800">{guide.what}</p>
      {found ? <p className="mt-1 text-xs text-gray-600">Found: {found}</p> : null}
      <p className="mt-2 text-xs text-gray-600">
        <span className="font-medium">Why it matters:</span> {guide.why}
      </p>
      {writerFixes ? (
        <details className="mt-2 text-xs text-gray-800">
          <summary className="cursor-pointer text-emerald-800">
            <span className="font-medium">The writer fixes this</span> when you click Rewrite the article. Fix it yourself instead:
          </summary>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            {guide.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </details>
      ) : (
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-gray-800">
          {guide.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      )}
      {suggestion && (suggestion.options.length > 0 || suggestion.note) ? (
        <div className="mt-3 rounded-md border border-yellow-300 bg-yellow-50 p-3">
          <div className="text-xs font-semibold text-yellow-900">Suggested fix</div>
          <p className="mt-1 text-xs text-yellow-900">Insert adds the fix to the draft editor. Open Edit draft to review it, then save.</p>
          {suggestion.note && <p className="mt-1 text-xs text-yellow-900">{suggestion.note}</p>}
          <div className="mt-2 space-y-2">
            {suggestion.options.map((o, i) => (
              <div key={i} className="rounded border border-yellow-200 bg-white p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-gray-700">{o.label}</span>
                  <CopyButton text={o.text} label="Copy" />
                    <Button size="sm" variant="secondary" onClick={() => queueFix(o)}>
                      Insert
                    </Button>
                </div>
                <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-gray-800">{o.text}</pre>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {guide.setting ? (
        <p className="mt-2 text-xs">
          <span className="text-gray-600">Setting:</span>{" "}
          <Link className="font-medium text-brand-700 underline" href={settingHref(siteId, guide.setting.section)}>
            {guide.setting.label}
          </Link>
        </p>
      ) : null}
    </div>
  )
}

/** QA report for one draft, opened from the ticket header in a modal. Explains each failure and how to fix it. */
export function QaReportDialog({ qa, version, siteId, suggestions = [], label }: { qa: QaReport | null; version: number; siteId: string; suggestions?: Suggestion[]; label?: string }) {
  const byCheck = new Map(suggestions.map((s) => [s.checkId, s]))
  const failed = qa ? qa.checks.filter((c) => !c.passed) : []
  const critical: Check[] = failed.filter((c) => c.critical)
  const improve: Check[] = failed.filter((c) => !c.critical)
  const lowAreas = qa ? Object.entries(qa.areaScores).filter(([, v]) => v < 3) : []

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="default">
          {label ?? "Quality check"}
          {!label && qa && (
            <Badge className={qa.passed ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}>
              {qa.passed ? "Passed" : "Needs fixes"} · {qa.score}/40
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Quality check · version {version}</DialogTitle>
          <DialogDescription>
            {qa ? `Reading grade ${qa.readingGrade ?? "?"}` : "The quality check runs after the writer finishes a draft."}
          </DialogDescription>
        </DialogHeader>

        {!qa && (
          <div className="rounded-md border p-4 text-sm text-gray-700">
            <p>The quality check tests the draft against your rules. It runs automatically when the writer finishes.</p>
          </div>
        )}

        {qa && (
          <div className="space-y-5 text-sm">
            <div className={`rounded-md p-3 ${qa.passed ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
              <p className="font-semibold">{qa.passed ? "Ready to publish." : "Not ready to publish yet."}</p>
              <p className="mt-1 text-xs">
                {qa.passed
                  ? "Every must-fix check passed. The items below are optional improvements."
                  : critical.length + qa.criticalFails.length === 0
                    ? `The score is ${qa.score} of 40, which is below the minimum. Make the changes under "Also fix", then click Rewrite the article so the new draft is checked.`
                    : `Click Rewrite the article: the writer fixes the ${critical.length + qa.criticalFails.length} must-fix item${critical.length + qa.criticalFails.length === 1 ? "" : "s"} below and the new draft is checked. Only items that need an image, a fact or a decision from you are marked as yours.`}
              </p>
            </div>

            <details className="rounded-md border p-3 text-xs text-gray-700">
              <summary className="cursor-pointer font-medium text-gray-900">How the quality check works</summary>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>The check runs automatic tests (length, headings, links, dashes) and an AI review (intent, voice, accuracy).</li>
                <li>Must-fix items block publishing. Improve items make the article better but do not block it.</li>
                <li>Each item shows what it means, why it matters, the steps, and the setting that controls it.</li>
                <li>After you edit, click Rewrite the article so the new draft is checked from the start.</li>
              </ul>
            </details>

            <p className="whitespace-pre-wrap text-gray-700">{qa.summary}</p>

            <div className="space-y-2.5">
              {Object.entries(qa.areaScores).map(([k, val]) => (
                <div key={k} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{AREA_LABEL[k] ?? k}</span>
                    <span className={val < 3 ? "font-semibold text-red-600" : "tabular-nums text-muted-foreground"}>{val}/5</span>
                  </div>
                  <Progress value={(val / 5) * 100} className="h-1.5" />
                </div>
              ))}
            </div>

            {(critical.length > 0 || qa.criticalFails.length > 0) && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-red-700">Must fix</div>
                {critical.map((c) => (
                  <FixCard key={c.id} title={c.label} found={c.detail} guide={guideFor(c.id)} siteId={siteId} tone="critical" suggestion={byCheck.get(c.id)} writerFixes={!NEEDS_YOU.has(c.id)} />
                ))}
                {qa.criticalFails.map((c, i) => (
                  <div key={`ai-${i}`} className="rounded-md border border-red-200 bg-red-50/50 p-3 text-xs text-red-800">
                    <span className="font-semibold">AI review:</span> {c}
                    <p className="mt-1 text-gray-700">The writer fixes this when you click Rewrite the article. You do not need to find the sentence or edit the draft.</p>
                  </div>
                ))}
              </div>
            )}

            {(improve.length > 0 || lowAreas.length > 0 || qa.requiredFixes.length > 0) && (
              <div className="space-y-2">
                <div className="text-xs font-semibold">{qa.passed ? "Optional improvements" : "Also fix"}</div>
                {improve.map((c) => (
                  <FixCard key={c.id} title={c.label} found={c.detail} guide={guideFor(c.id)} siteId={siteId} tone="improve" suggestion={byCheck.get(c.id)} writerFixes={!NEEDS_YOU.has(c.id)} />
                ))}
                {lowAreas.map(([k, v]) => (
                  <FixCard
                    key={k}
                    title={`${AREA_LABEL[k] ?? k} (${v}/5)`}
                    guide={AREA_GUIDE[k] ?? guideFor(k)}
                    siteId={siteId}
                    tone="improve"
                  />
                ))}
                {qa.requiredFixes.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4 text-xs text-gray-700">
                    {qa.requiredFixes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {qa.passed && critical.length === 0 && improve.length === 0 && lowAreas.length === 0 && (
              <p className="text-xs text-gray-600">Nothing to fix. Read the draft once more, then publish or ask for a review.</p>
            )}

            <Separator />

            <details>
              <summary className="cursor-pointer text-xs font-semibold">See all {qa.checks.length} automatic tests</summary>
              <ul className="mt-2 space-y-1.5 text-xs">
                {qa.checks.map((c) => (
                  <li key={c.id} className="flex gap-2">
                    <span className={c.passed ? "text-emerald-600" : c.critical ? "text-red-600" : "text-amber-600"}>{c.passed ? "✓" : c.critical ? "✗" : "!"}</span>
                    <span>
                      <span className="font-medium">{c.label}.</span> {c.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
