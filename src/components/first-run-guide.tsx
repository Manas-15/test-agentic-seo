"use client"

import { useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

// Remembers, on this browser only, that the walkthrough was closed. Nothing else depends on it.
const KEY = "aseo.ticketGuide.v1"

function readClosed() {
  try {
    return localStorage.getItem(KEY) === "closed"
  } catch {
    return false
  }
}

// Hidden on the server, so the first render matches and the guide does not flash in for returning users.
const subscribe = () => () => {}

const STEPS = [
  {
    title: "Write the draft",
    body: "Click Write the article. The writer uses the outline, your product facts and your rules. It takes a few minutes.",
  },
  {
    title: "Read the quality check",
    body: "Open Quality check. Start with the items marked Must fix. Each one says what is wrong, why it matters and the steps to fix it.",
  },
  {
    title: "Fix the draft",
    body: "Select the text that needs a change and add a note. Use Ready-made blocks below for tables, pros and cons, and FAQs.",
  },
  {
    title: "Rewrite the article",
    body: "Click Rewrite the article. The writer applies your notes, and the quality check runs again on the new version.",
  },
]

/** First-time walkthrough for a ticket. Closes for good on this browser once dismissed. */
export function FirstRunGuide() {
  const closedBefore = useSyncExternalStore(subscribe, readClosed, () => true)
  const [closedNow, setClosedNow] = useState(false)

  if (closedBefore || closedNow) return null

  const close = () => {
    setClosedNow(true)
    try {
      localStorage.setItem(KEY, "closed")
    } catch {
      // The browser blocks storage: the guide stays closed for this visit only.
    }
  }

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>New here? Four steps from idea to a draft you can publish</CardTitle>
        <CardDescription>You do not need SEO experience. Follow these in order.</CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" onClick={close}>
            Got it
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-3 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3 rounded-md border p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</span>
              <span className="text-sm">
                <span className="font-medium">{s.title}.</span> <span className="text-gray-700">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
