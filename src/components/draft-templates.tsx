"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CopyButton } from "@/components/forms"
import { DRAFT_TEMPLATES } from "@/lib/templates/draft-templates"

/** Copyable blocks for a draft, with the rules that keep them helpful and passing QA. */
export function DraftTemplates() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ready-made blocks</CardTitle>
        <CardDescription>
          Copy a block. Select the place in the draft where it should go, add it as a review note with the block text, then click
          &quot;Rewrite and QA again&quot;. QA checks the facts in the block.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {DRAFT_TEMPLATES.map((t) => (
          <details key={t.id} className="rounded-md border p-3">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-medium">
              {t.name}
              <span className="text-xs font-normal text-muted-foreground">{t.useWhen}</span>
            </summary>
            <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-gray-700">
              {t.tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{t.markdown}</pre>
            <div className="mt-2">
              <CopyButton text={t.markdown} label="Copy block" />
            </div>
          </details>
        ))}
      </CardContent>
    </Card>
  )
}
