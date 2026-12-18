"use client";

import { useEffect, useState, useTransition, type DragEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { GripVertical } from "lucide-react";
import { publishReadyTicketAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Only cards from Ready can be dragged, and only the Published column accepts them. The server checks again.
const DRAG_TYPE = "application/x-ready-ticket";
const DRAG_EVENT = "ready-card-drag";

const tell = (name: string, detail: unknown) => window.dispatchEvent(new CustomEvent(name, { detail }));

/** A Ready card: drag it to Published. */
export function ReadyDragCard({ ticketId, children }: { ticketId: string; children: ReactNode }) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      draggable
      title="Drag to Published"
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, ticketId);
        e.dataTransfer.effectAllowed = "move";
        setDragging(true);
        tell(DRAG_EVENT, true);
      }}
      onDragEnd={() => {
        setDragging(false);
        tell(DRAG_EVENT, false);
      }}
      className={cn("group/drag relative cursor-grab rounded-xl transition active:cursor-grabbing", dragging && "scale-[0.98] opacity-40")}
    >
      <GripVertical className="pointer-events-none absolute right-1.5 top-1.5 z-10 size-4 text-muted-foreground/50 opacity-0 transition-opacity group-hover/drag:opacity-100" aria-hidden />
      {children}
    </div>
  );
}

/**
 * The whole Published column. While a Ready card is dragged, the column lights up with a clear target.
 * Dropping a card asks once before the article is marked published.
 */
export function PublishedDropZone({ siteId, children }: { siteId: string; children: ReactNode }) {
  const router = useRouter();
  const [dragActive, setDragActive] = useState(false);
  const [over, setOver] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const accepts = (e: DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);

  useEffect(() => {
    const onDrag = (e: Event) => {
      const on = (e as CustomEvent<boolean>).detail;
      setDragActive(on);
      if (!on) setOver(false);
      else setMsg(null);
    };
    window.addEventListener(DRAG_EVENT, onDrag);
    return () => {
      window.removeEventListener(DRAG_EVENT, onDrag);
    };
  }, []);

  function confirm() {
    const id = pendingId;
    setPendingId(null);
    if (!id) return;
    start(async () => {
      const res = await publishReadyTicketAction(siteId, id);
      setMsg({ ok: !!res?.ok, text: res?.message ?? "Could not publish." });
      if (res?.ok) router.refresh();
    });
  }

  return (
    <div
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        setOver(false);
        setDragActive(false);
        setMsg(null);
        setPendingId(e.dataTransfer.getData(DRAG_TYPE));
      }}
      className={cn(
        "relative min-w-0 rounded-xl transition",
        dragActive && !over && "outline-2 outline-dashed outline-offset-2 outline-emerald-300",
        over && "bg-emerald-50 ring-2 ring-emerald-500 ring-offset-2",
      )}
    >
      {children}
      {dragActive && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-2 bottom-2 rounded-lg border-2 border-dashed px-3 py-4 text-center text-sm font-medium",
            over ? "border-emerald-500 bg-emerald-100 text-emerald-800" : "border-emerald-300 bg-white/90 text-emerald-700",
          )}
        >
          {over ? "Release to mark as published" : "Drop here to mark as published"}
        </div>
      )}
      {(pendingId || pending || msg) && (
        <div role="status" className="absolute inset-x-2 top-2 z-20 space-y-2 rounded-lg border bg-white p-3 text-xs shadow-lg">
          {pendingId && (
            <>
              <p className="font-medium text-gray-900">Mark this article as published?</p>
              <p className="text-muted-foreground">This only updates the status here. It does not change your website, so the new version must already be live on its page.</p>
              <div className="flex gap-2">
                <Button type="button" size="sm" onClick={confirm}>
                  Yes, mark published
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setPendingId(null)}>
                  Cancel
                </Button>
              </div>
            </>
          )}
          {pending && <p className="text-muted-foreground">Saving...</p>}
          {msg && (
            <div className="flex items-start justify-between gap-2">
              <p className={cn("break-words", msg.ok ? "text-emerald-700" : "text-red-700")}>{msg.text}</p>
              <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMsg(null)} aria-label="Dismiss">
                ×
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
