"use client"

import { useState, useTransition, type ReactNode } from "react"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import type { QaReport } from "@/db/schema"
import { Badge as UiBadge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { settingHref } from "@/lib/qa/guide"
import { WHERE_LABEL, buildAsks, type Ask } from "@/lib/qa/asks"

type FactsActions = {
  propose: () => Promise<{ ok: boolean; facts?: string; message?: string }>
  save: (facts: string) => Promise<{ ok?: boolean; message?: string } | null>
}

/** Reads the live website, proposes new approved facts, and saves them only after the user confirms. */
function FactsUpdater({ actions }: { actions: FactsActions }) {
  const [pending, start] = useTransition()
  const [facts, setFacts] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  return (
    <div className="mt-3 space-y-2 rounded-md border border-dashed p-3">
      {facts === null ? (
        <Button type="button" size="sm" disabled={pending} onClick={() => start(async () => {
          setMessage("")
          const r = await actions.propose()
          if (r.ok && r.facts) setFacts(r.facts)
          else setMessage(r.message ?? "Could not read the website.")
        })}>
          {pending ? "Reading your website..." : "Update approved facts from my website"}
        </Button>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Read these facts. They come from your live pages. Edit anything that is wrong, then save.</p>
          <textarea className="min-h-40 w-full rounded-md border bg-background p-2 text-xs" value={facts} onChange={(e) => setFacts(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={pending} onClick={() => start(async () => {
              const r = await actions.save(facts)
              setMessage(r?.message ?? "")
              if (r?.ok) setFacts(null)
            })}>
              {pending ? "Saving..." : "Save facts and write a new draft"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setFacts(null)}>
              Cancel
            </Button>
          </div>
        </>
      )}
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </div>
  )
}

function AskCard({ n, ask, siteId, facts }: { n: number; ask: Ask; siteId: string; facts?: FactsActions }) {
  return (
    <li className="rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-5 items-center justify-center rounded-full bg-red-100 text-xs font-semibold text-red-700">{n}</span>
        <span className="text-sm font-semibold">{ask.title}</span>
        {ask.needsYou && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">Needs you</span>}
        {!ask.must && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Optional</span>}
      </div>
      <p className="mt-2 text-sm">{ask.ask}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        Where: <span className="font-medium text-foreground">{WHERE_LABEL[ask.where]}</span>
        {ask.setting && (
          <>
            {" · "}
            <Link className="font-medium text-brand-700 underline" href={settingHref(siteId, ask.setting.section)}>
              {ask.setting.label}
            </Link>
          </>
        )}
      </p>
      {ask.id === "facts-conflict" && facts && <FactsUpdater actions={facts} />}
    </li>
  )
}

/**
 * The "Needs your decision" badge. Click it to see the specific changes to make, in order, and where to make each one.
 * `children` are the action buttons (for example Rewrite the article).
 */
export function NeedsActionBadge({ qa, version, siteId, label, facts, children }: { qa: QaReport; version: number; siteId: string; label: string; facts?: FactsActions; children?: ReactNode }) {
  const asks = buildAsks(qa)
  const mine = asks.filter((a) => a.needsYou)
  const writer = asks.filter((a) => !a.needsYou)
  const must = asks.filter((a) => a.must).length
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`${label}. Click to see what to change.`}>
          <UiBadge variant="secondary" className="cursor-pointer rounded-md bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300">
            {label}
            <ChevronRight className="size-3" aria-hidden />
          </UiBadge>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>What to change · version {version}</DialogTitle>
          <DialogDescription>
            Score {qa.score} of 40. {must} must-fix item{must === 1 ? "" : "s"} block publishing. Make these changes in Edit draft, and the check runs again when you save.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5 text-sm">
          {mine.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Only you can do these</h3>
              <p className="text-xs text-muted-foreground">They need a real fact, an image or a decision. The writer cannot invent them.</p>
              <ol className="space-y-2">
                {mine.map((a, i) => (
                  <AskCard key={a.id} n={i + 1} ask={a} siteId={siteId} facts={facts} />
                ))}
              </ol>
            </section>
          )}
          {writer.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">The writer can do these</h3>
              <p className="text-xs text-muted-foreground">Click Rewrite the article, or make the change yourself in Edit draft.</p>
              <ol className="space-y-2">
                {writer.map((a, i) => (
                  <AskCard key={a.id} n={mine.length + i + 1} ask={a} siteId={siteId} facts={facts} />
                ))}
              </ol>
            </section>
          )}
          {asks.length === 0 && <p className="text-muted-foreground">The report has no open items. Click Check quality again.</p>}
          {children && <div className="flex flex-wrap items-center gap-2 border-t pt-4">{children}</div>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
