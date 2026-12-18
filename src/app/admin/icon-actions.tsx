"use client";

import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** Shared look of every icon action in the admin tables: a borderless icon button with a tooltip. */
export const ICON_BUTTON = { variant: "ghost", size: "icon-sm" } as const;
const DANGER = "text-rose-700 hover:bg-rose-50 hover:text-rose-800";

/** Wrap a row's icons in this once, so the tooltips work. */
export function IconRow({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex items-center justify-end gap-0.5">{children}</div>
    </TooltipProvider>
  );
}

export function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="max-w-64 text-balance">{label}</TooltipContent>
    </Tooltip>
  );
}

/** An icon button that runs something. Pass `run` for a server action (shows a spinner while it runs) or `onClick` for a plain handler. */
export function IconAction({
  label,
  run,
  onClick,
  danger,
  confirm,
  busy,
  children,
}: {
  label: string;
  run?: () => Promise<void>;
  onClick?: () => void;
  danger?: boolean;
  confirm?: string;
  busy?: boolean;
  children: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  return (
    <Tip label={label}>
      <Button
        type="button"
        {...ICON_BUTTON}
        aria-label={label}
        disabled={pending || busy}
        className={danger ? DANGER : undefined}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          if (run) start(() => run());
          else onClick?.();
        }}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : children}
      </Button>
    </Tip>
  );
}

/** An icon that is not available, with the reason in its tooltip. The span lets the tooltip show on a disabled button. */
export function DisabledIcon({ label, reason, children }: { label: string; reason: string; children: React.ReactNode }) {
  return (
    <Tip label={`${label} is not available: ${reason}`}>
      <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-md focus-visible:outline-2">
        <Button type="button" {...ICON_BUTTON} disabled aria-label={`${label} (not available)`} className="pointer-events-none">
          {children}
        </Button>
      </span>
    </Tip>
  );
}
