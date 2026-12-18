"use client";

import { useCallback, useState, useTransition } from "react";
import { ExternalLink, ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { imageSrc } from "@/lib/featured/defaults";
import { deleteBadgeAction, setBadgeActiveAction } from "./actions";
import { IconAction, IconRow } from "../icon-actions";
import { BadgeForm, EMPTY_BADGE, type BadgeInput } from "./badge-form";

export type LogoRow = BadgeInput & { id: string };

function host(url: string) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return url;
  }
}

/** The Featured Logos list with an add/edit popup. */
export function FeaturedLogos({ logos }: { logos: LogoRow[] }) {
  // editing: null = closed, "new" = add form, otherwise the logo being edited.
  const [editing, setEditing] = useState<LogoRow | "new" | null>(null);
  const [pending, start] = useTransition();
  const close = useCallback(() => setEditing(null), []);
  const shown = logos.filter((l) => l.active).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{logos.length}</span> {logos.length === 1 ? "logo" : "logos"} · {shown} shown on the site
        </p>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add New
        </Button>
      </div>

      {logos.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-white px-6 py-14 text-center">
          <ImageIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">No featured logos yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Add the badges from directories that list AgenticSEO. They appear above the footer of the marketing site.</p>
          <Button size="sm" className="mt-2" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Add New
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white px-2 pb-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Logo</TableHead>
                <TableHead>Name / Title</TableHead>
                <TableHead>Web URL</TableHead>
                <TableHead>Link Rel</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Shown</TableHead>
                <TableHead className="w-[1%] whitespace-nowrap text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logos.map((l, i) => (
                <TableRow key={l.id} className={l.active ? "" : "opacity-60"}>
                  <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                  <TableCell>
                    <div className="flex h-14 w-28 items-center justify-center rounded-lg border bg-muted/40 p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageSrc(l.imgSrc)} alt={l.name} className="max-h-full max-w-full object-contain" />
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{l.name}</TableCell>
                  <TableCell className="max-w-[16rem]">
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-blue-600 hover:underline">
                      <span className="truncate">{host(l.href)}</span>
                      <ExternalLink className="size-3 shrink-0" />
                    </a>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {l.rel.split(" ").map((r) => (
                        <span key={r} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                          {r}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {l.width ?? "–"} × {l.height ?? "–"}
                  </TableCell>
                  <TableCell>
                    <Switch
                      size="sm"
                      checked={l.active}
                      disabled={pending}
                      aria-label={l.active ? "Hide on the site" : "Show on the site"}
                      onCheckedChange={(v) => start(() => setBadgeActiveAction(l.id, v))}
                    />
                  </TableCell>
                  <TableCell>
                    <IconRow>
                      <IconAction label="Edit" onClick={() => setEditing(l)}>
                        <Pencil className="size-4" />
                      </IconAction>
                      <IconAction label="Delete" danger busy={pending} confirm={`Delete "${l.name}"? This cannot be undone.`} run={() => deleteBadgeAction(l.id)}>
                        <Trash2 className="size-4" />
                      </IconAction>
                    </IconRow>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add New Featured Logo" : "Edit Featured Logo"}</DialogTitle>
          </DialogHeader>
          {editing ? (
            <BadgeForm key={editing === "new" ? "new" : editing.id} id={editing === "new" ? undefined : editing.id} initial={editing === "new" ? EMPTY_BADGE : editing} onDone={close} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
