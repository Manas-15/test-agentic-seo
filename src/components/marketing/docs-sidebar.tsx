import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { DocsSearch } from "@/components/marketing/docs-search";
import { DOC_SECTIONS, docSearchEntries, getDocs } from "@/lib/content";
import { cn } from "@/lib/utils";

/** Docs navigation: a search box, then one collapsible group per topic. The group of the page you are on is open. Server component. */
export function DocsSidebar({ currentHref, currentSection }: { currentHref?: string; currentSection?: string }) {
  const docs = getDocs();
  const openSection = currentSection ?? docs.find((d) => d.href === currentHref)?.section;
  return (
    <div className="space-y-4">
      <DocsSearch entries={docSearchEntries()} size="sm" />
      <nav aria-label="Docs" className="text-sm">
        <Link href="/docs" className={cn("block rounded-md px-3 py-1.5 text-gray-700 hover:bg-gray-100 dark:text-foreground/80 dark:hover:bg-muted", !currentHref && !currentSection && "font-medium text-brand-700")}>
          Overview
        </Link>
        {DOC_SECTIONS.map((s) => {
          const items = docs.filter((d) => d.section === s.slug);
          if (!items.length) return null;
          return (
            <details key={s.slug} open={s.slug === openSection} className="group mt-0.5">
              <summary className={cn("flex cursor-pointer list-none items-center justify-between rounded-md px-3 py-1.5 text-gray-700 hover:bg-gray-100 dark:text-foreground/80 dark:hover:bg-muted [&::-webkit-details-marker]:hidden", s.slug === openSection && "font-medium text-brand-700")}>
                {s.name}
                <ChevronRightIcon className="size-4 text-gray-400 transition-transform group-open:rotate-90" aria-hidden />
              </summary>
              <ul className="my-1 ml-3 space-y-0.5 border-l border-gray-200 dark:border-border">
                {items.map((d) => (
                  <li key={d.href}>
                    <Link
                      href={d.href}
                      className={cn(
                        "-ml-px block border-l py-1 pl-3 leading-snug transition-colors",
                        currentHref === d.href ? "border-brand-600 font-medium text-brand-700" : "border-transparent text-gray-600 hover:text-gray-900 dark:hover:text-foreground",
                      )}
                    >
                      {d.meta.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </nav>
    </div>
  );
}
