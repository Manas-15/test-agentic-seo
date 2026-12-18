"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";

function ImportButton({ hasFile }: { hasFile: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || !hasFile}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
      {pending ? "Importing..." : "Import .md"}
    </Button>
  );
}

/** Choose a .md file (click or drop it), see its name, and import it. The button shows a spinner while the file is read and saved. */
export function ImportForm({ action }: { action: (fd: FormData) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [over, setOver] = useState(false);
  const pick = (files: FileList | null) => setName(files?.[0]?.name ?? "");

  return (
    <form action={action} className="flex flex-wrap items-center gap-3 px-6 pb-6">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (input.current && e.dataTransfer.files.length) {
            input.current.files = e.dataTransfer.files;
            pick(e.dataTransfer.files);
          }
        }}
        className={`flex min-w-72 flex-1 cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm transition-colors hover:bg-muted/40 ${over ? "border-brand-500 bg-brand-50" : "bg-white"}`}
      >
        <FileText className="size-5 shrink-0 text-muted-foreground" />
        <span className={`min-w-0 flex-1 truncate ${name ? "font-medium" : "text-muted-foreground"}`}>{name || "Choose a .md file or drop it here"}</span>
        {name ? (
          <button
            type="button"
            aria-label="Remove the chosen file"
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={(e) => {
              e.preventDefault();
              if (input.current) input.current.value = "";
              setName("");
            }}
          >
            <X className="size-4" />
          </button>
        ) : (
          <span className="rounded-md border px-2 py-1 text-xs font-medium">Browse</span>
        )}
        <input ref={input} type="file" name="file" accept=".md,text/markdown" required className="sr-only" onChange={(e) => pick(e.target.files)} />
      </label>
      <ImportButton hasFile={Boolean(name)} />
    </form>
  );
}
