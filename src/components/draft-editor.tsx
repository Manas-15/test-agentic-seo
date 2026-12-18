"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import type { FaqItem } from "@/db/schema"
import type { FormState } from "@/app/actions"
import { ActionForm } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { faqToText } from "@/lib/faq-text"
import { DRAFT_TEMPLATES } from "@/lib/templates/draft-templates"
import { drainFixes, onQueuedFix, type QueuedFix } from "@/lib/qa/draft-queue"

export type DraftQa = { score: number; passed: boolean; checks: { id: string; label: string; passed: boolean; detail: string }[] }
type Draft = { title: string; excerpt: string; metaTitle: string; metaDescription: string; bodyMarkdown: string; faq: FaqItem[] }
type Fields = { title: string; excerpt: string; metaTitle: string; metaDescription: string; body: string; faq: string }

/** Applies one suggested fix to the fields: a title or meta field, a paragraph it replaces, or a block at the top or end. */
function applyFix(f: Fields, fix: QueuedFix): Fields {
  if (fix.field) return { ...f, [fix.field]: fix.text }
  if (fix.from && f.body.includes(fix.from)) return { ...f, body: f.body.replace(fix.from, fix.text) }
  if (fix.place === "top") return { ...f, body: `${fix.text}\n\n${f.body}` }
  return { ...f, body: `${f.body.replace(/\s*$/, "")}\n\n${fix.text}\n` }
}

function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-foreground">{children}</span>
}

/**
 * Edits the latest draft in a two-column layout: the article on the left, the QA report and meta fields on the right.
 * Saving makes a new version and runs QA on it. Fixes queued from the QA report are applied here,
 * and ready-made blocks insert at the cursor.
 */
export function DraftEditor({ action, draft, qa }: { action: (state: FormState, fd: FormData) => Promise<FormState>; draft: Draft; qa?: DraftQa }) {
  const [fields, setFields] = useState<Fields>({
    title: draft.title,
    excerpt: draft.excerpt,
    metaTitle: draft.metaTitle,
    metaDescription: draft.metaDescription,
    body: draft.bodyMarkdown,
    faq: faqToText(draft.faq),
  })
  const [applied, setApplied] = useState(0)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const apply = (items: QueuedFix[]) => {
      if (items.length === 0) return
      setFields((prev) => items.reduce(applyFix, prev))
      setApplied((n) => n + items.length)
    }
    apply(drainFixes())
    return onQueuedFix((fix) => apply([fix]))
  }, [])

  const insert = (markdown: string) => {
    const el = ref.current
    const at = el?.selectionStart ?? fields.body.length
    const end = el?.selectionEnd ?? at
    const before = fields.body.slice(0, at)
    const after = fields.body.slice(end)
    const gap = before.endsWith("\n\n") || before === "" ? "" : "\n\n"
    const tail = after.startsWith("\n\n") || after === "" ? "" : "\n\n"
    setFields((f) => ({ ...f, body: `${before}${gap}${markdown}\n${tail}${after}` }))
    requestAnimationFrame(() => {
      if (!el) return
      el.focus()
      const pos = before.length + gap.length + markdown.length + 1
      el.setSelectionRange(pos, pos)
    })
  }

  const failing = qa ? qa.checks.filter((c) => !c.passed).length : 0

  return (
    <ActionForm action={action} submitLabel="Save as new version and run QA">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-4">
          {applied > 0 && (
            <p className="rounded-md border border-yellow-300 bg-yellow-50 p-3 text-xs text-yellow-900">
              {applied} suggested fix{applied === 1 ? "" : "es"} added from the QA report. Review the text, then save to run QA again.
            </p>
          )}
          <label className="block">
            <Label>Title</Label>
            <Input name="title" value={fields.title} className="text-base font-semibold" onChange={(e) => setFields((f) => ({ ...f, title: e.target.value }))} />
          </label>
          <label className="block">
            <Label>Excerpt</Label>
            <Textarea name="excerpt" value={fields.excerpt} rows={2} onChange={(e) => setFields((f) => ({ ...f, excerpt: e.target.value }))} />
            <span className="mt-1 block text-xs text-muted-foreground">One or two sentences. Shown on cards and under the title.</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Insert at the cursor:</span>
            {DRAFT_TEMPLATES.map((t) => (
              <Button key={t.id} type="button" variant="outline" size="sm" onClick={() => insert(t.markdown)}>
                {t.name}
              </Button>
            ))}
          </div>
          <label className="block">
            <Label>Body (Markdown)</Label>
            <Textarea
              ref={ref}
              name="body"
              value={fields.body}
              onChange={(e) => setFields((f) => ({ ...f, body: e.target.value }))}
              rows={22}
              className="font-mono text-xs"
            />
            <span className="mt-1 block text-xs text-muted-foreground">## Heading, ### Subheading, - list, **bold**, [link](https://...), &gt; quote</span>
          </label>
          <label className="block">
            <Label>FAQ</Label>
            <Textarea name="faq" value={fields.faq} rows={6} className="font-mono text-xs" onChange={(e) => setFields((f) => ({ ...f, faq: e.target.value }))} />
            <span className="mt-1 block text-xs text-muted-foreground">
              Blocks of &quot;Q: question&quot; and &quot;A: answer&quot;, separated by an empty line. Up to 10.
            </span>
          </label>
        </div>

        <aside className="min-w-0 space-y-4">
          {qa && (
            <div className="rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label>QA report</Label>
                <span className={`-mt-1.5 rounded-md px-2 py-0.5 text-sm font-semibold ${qa.passed ? "bg-brand-50 text-brand-700" : "bg-rose-50 text-rose-700"}`}>
                  {qa.score}/40
                </span>
              </div>
              <p className="mb-2 text-xs text-muted-foreground">{failing === 0 ? "All checks pass." : `${failing} check${failing === 1 ? "" : "s"} to fix.`}</p>
              <ul className="space-y-2 text-xs">
                {[...qa.checks]
                  .sort((a, b) => Number(a.passed) - Number(b.passed))
                  .map((c) => (
                    <li key={c.id} className="flex gap-2">
                      <span className={`w-3 shrink-0 font-bold ${c.passed ? "text-brand-600" : "text-rose-600"}`}>{c.passed ? "✓" : "✕"}</span>
                      <span>
                        <b className="font-medium">{c.label}</b>
                        {!c.passed && <span className="block text-muted-foreground">{c.detail}</span>}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <div className="space-y-3 rounded-lg border p-3">
            <label className="block">
              <Label>Meta title</Label>
              <Input name="metaTitle" value={fields.metaTitle} onChange={(e) => setFields((f) => ({ ...f, metaTitle: e.target.value }))} />
            </label>
            <label className="block">
              <Label>Meta description</Label>
              <Textarea name="metaDescription" value={fields.metaDescription} rows={3} onChange={(e) => setFields((f) => ({ ...f, metaDescription: e.target.value }))} />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">Saving keeps the old version, so you can go back to it.</p>
        </aside>
      </div>
    </ActionForm>
  )
}
