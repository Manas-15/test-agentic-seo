"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, Globe, Plus, Search } from "lucide-react";
import { createSiteAction } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type SwitcherSite = { id: string; name: string; host: string };

/** The site's favicon, the same one the site card shows. Falls back to a globe when the site has none. */
function SiteLogo({ host }: { host: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Globe className="size-4 shrink-0 text-muted-foreground" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/site-icon?host=${encodeURIComponent(host)}`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      className="size-4 shrink-0 rounded-sm object-contain"
      onError={() => setFailed(true)}
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth <= 16 && e.currentTarget.naturalWidth === e.currentTarget.naturalHeight) setFailed(true);
      }}
    />
  );
}

/**
 * Site name at the top of the sidebar. Opens a searchable list to switch site, and "Add a site" opens a form in a window.
 * Hidden when the sidebar is a narrow icon rail.
 */
export function SiteSwitcher({ current, sites }: { current?: SwitcherSite; sites: SwitcherSite[] }) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();
  const shown = sites.filter((s) => !q || s.host.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  return (
    <div className="px-2 pb-1 group-data-[collapsible=icon]:hidden">
      <DropdownMenu onOpenChange={(o) => o && setQuery("")}>
        <DropdownMenuTrigger className="flex w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left outline-none hover:border-brand-300 focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex min-w-0 items-center gap-2">
            {current ? <SiteLogo key={current.host} host={current.host} /> : null}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{current ? current.host : "Your sites"}</span>
              <span className="block truncate text-xs text-muted-foreground">{current ? "Switch site or add one" : `${sites.length} ${sites.length === 1 ? "site" : "sites"}`}</span>
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-64 border border-input shadow-xl dark:bg-secondary">
          <div className="mb-1 flex items-center gap-2 rounded-md border border-input bg-background px-2">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Search sites"
              aria-label="Search sites"
              className="w-full bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Your sites</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href="/sites" className="gap-2">
              <Globe className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-medium">All sites</span>
              {current ? null : <Check className="size-4 text-brand-600" />}
            </Link>
          </DropdownMenuItem>
          <div className="max-h-56 overflow-y-auto">
            {shown.length === 0 ? <p className="px-2 py-2 text-sm text-muted-foreground">No site found.</p> : null}
            {shown.map((s) => (
              <DropdownMenuItem key={s.id} asChild>
                <Link href={`/sites/${s.id}`} className="gap-2">
                  <SiteLogo host={s.host} />
                  <span className="min-w-0 flex-1 truncate font-medium">{s.host}</span>
                  {s.id === current?.id ? <Check className="size-4 text-brand-600" /> : null}
                </Link>
              </DropdownMenuItem>
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setAdding(true)} className="font-medium text-brand-700">
            <Plus /> Add a site
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a site</DialogTitle>
            <DialogDescription>Add a website to start. You can add the keys and settings later.</DialogDescription>
          </DialogHeader>
          <ActionForm action={createSiteAction} submitLabel="Add site" onCancel={() => setAdding(false)}>
            <Field label="Site name">
              <Input name="name" placeholder="Acme Payroll" required autoFocus />
            </Field>
            <Field label="Website URL">
              <Input name="siteUrl" placeholder="https://acme.com" required />
            </Field>
          </ActionForm>
        </DialogContent>
      </Dialog>
    </div>
  );
}
