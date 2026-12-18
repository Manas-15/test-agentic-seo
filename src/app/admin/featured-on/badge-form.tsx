"use client";

import { useActionState, useEffect } from "react";
import { saveBadgeAction, type SaveState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_HEIGHT, DEFAULT_REL, DEFAULT_WIDTH, REL_OPTIONS } from "@/lib/featured/defaults";

export type BadgeInput = { name: string; href: string; imgSrc: string; rel: string; width: number | null; height: number | null; position: number; active: boolean };

export const EMPTY_BADGE: BadgeInput = { name: "", href: "", imgSrc: "", rel: DEFAULT_REL, width: null, height: null, position: 0, active: true };

const field = "space-y-1.5";

/** Create and edit form for one "Featured on" logo. Width and height are placeholders: left empty, the defaults apply. */
export function BadgeForm({ id, initial, onDone }: { id?: string; initial: BadgeInput; onDone: () => void }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveBadgeAction, null);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="space-y-5">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {state?.error ? <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{state.error}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={field}>
          <Label htmlFor="name">
            Name / Title <span className="text-rose-600">*</span>
          </Label>
          <Input id="name" name="name" required defaultValue={initial.name} placeholder="Enter title" />
        </div>
        <div className={field}>
          <Label htmlFor="rel">Link Rel</Label>
          <select id="rel" name="rel" defaultValue={initial.rel} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
            {REL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className={field}>
        <Label htmlFor="imgSrc">SVG / Image URL</Label>
        <Textarea id="imgSrc" name="imgSrc" required rows={3} defaultValue={initial.imgSrc} className="font-mono text-xs" placeholder="<svg …></svg> or https://…/badge.svg" />
        <p className="text-xs text-muted-foreground">Paste inline SVG markup, or the address of an image.</p>
      </div>
      <div className={field}>
        <Label htmlFor="href">Web URL</Label>
        <Input id="href" name="href" type="url" required defaultValue={initial.href} placeholder="https://example.com" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={field}>
          <Label htmlFor="width">Width</Label>
          <Input id="width" name="width" type="number" min={1} max={2000} defaultValue={initial.width ?? ""} placeholder={String(DEFAULT_WIDTH)} />
        </div>
        <div className={field}>
          <Label htmlFor="height">Height</Label>
          <Input id="height" name="height" type="number" min={1} max={2000} defaultValue={initial.height ?? ""} placeholder={String(DEFAULT_HEIGHT)} />
        </div>
        <div className={field}>
          <Label htmlFor="position">Order</Label>
          <Input id="position" name="position" type="number" min={0} defaultValue={initial.position} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={initial.active} />
        Show on the website
      </label>
      <div className="flex items-center justify-end gap-4 border-t pt-4">
        <button type="button" onClick={onDone} className="text-sm text-muted-foreground hover:underline">
          Cancel
        </button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
