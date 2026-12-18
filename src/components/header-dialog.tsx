"use client"

import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

/** Header button that opens its content in a modal dialog. The content is rendered by the server page and passed in. */
export function HeaderDialog({
  label,
  title,
  description,
  badge,
  wide = false,
  variant = "outline",
  children,
}: {
  label: string
  title: string
  description?: string
  badge?: ReactNode
  /** Use the wider size for two-column content. */
  wide?: boolean
  /** "ghost" is for quiet, secondary actions. */
  variant?: "outline" | "ghost" | "default" | "secondary"
  children: ReactNode
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={variant}>
          {label}
          {badge}
        </Button>
      </DialogTrigger>
      <DialogContent className={`max-h-[85vh] overflow-y-auto ${wide ? "sm:max-w-5xl" : "sm:max-w-2xl"}`}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
