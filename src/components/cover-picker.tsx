"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

/** Lets the user pick a library image as the top image (cover) of an article. */
export function CoverPicker({
  options,
  choose,
}: {
  options: { id: string; alt: string }[]
  choose: (assetId: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const router = useRouter()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Change cover
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Choose the cover</DialogTitle>
          <DialogDescription>The image you pick goes on top of this article. It is the one shown in the preview and published.</DialogDescription>
        </DialogHeader>
        {options.length === 0 ? (
          <p className="text-sm text-muted-foreground">The library is empty. Make covers on the Image library page first.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    await choose(o.id)
                    setOpen(false)
                    router.refresh()
                  })
                }
                className="overflow-hidden rounded-lg border text-left transition hover:ring-2 hover:ring-ring disabled:opacity-60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/assets/${o.id}`} alt={o.alt} className="aspect-video w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
