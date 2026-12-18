"use client";

import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type VersionOption = { id: string; version: number; result: "passed" | "failed" | "unchecked"; when: string; latest: boolean };

const MARK: Record<VersionOption["result"], string> = { passed: " ✓", failed: " ✗", unchecked: "" };

const RESULT: Record<VersionOption["result"], { text: string; cls: string }> = {
  passed: { text: "Passed the check", cls: "text-emerald-700" },
  failed: { text: "Needs fixes", cls: "text-red-600" },
  unchecked: { text: "Not checked yet", cls: "text-muted-foreground" },
};

/** Dropdown to switch between draft versions. The open version shows on the button. */
export function VersionPicker({ versions, currentId }: { versions: VersionOption[]; currentId: string }) {
  const current = versions.find((v) => v.id === currentId) ?? versions[0];
  if (!current) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Choose a version of the draft"
          className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-brand-700"
        >
          v{current.version}
          {MARK[current.result]}
          <ChevronDown className="size-3 opacity-80" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Older versions stay as they were</DropdownMenuLabel>
        {versions.map((v) => (
          <DropdownMenuItem key={v.id} asChild>
            <Link href={`?v=${v.id}`} scroll={false} className="flex items-center gap-2">
              <span className="flex size-4 items-center justify-center">{v.id === currentId && <Check className="size-4" />}</span>
              <span className="flex flex-col">
                <span className="font-medium">
                  v{v.version}
                  {MARK[v.result]}
                  {v.latest && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(newest)</span>}
                </span>
                <span className="text-xs text-muted-foreground">
                  <span className={RESULT[v.result].cls}>{RESULT[v.result].text}</span> · written {v.when}
                </span>
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
