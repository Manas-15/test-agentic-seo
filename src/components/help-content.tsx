import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { SupportCards } from "@/components/support-cards";
import { ShowTourCard } from "@/components/show-tour-card";

const STEPS = [
  { title: "Ideas", text: "Finds what people search for" },
  { title: "Write", text: "Writes in your voice" },
  { title: "Check", text: "Quality check and your facts" },
  { title: "Download", text: "You copy it to your site" },
];

/**
 * The Help page, shared by the site sidebar (/sites/<id>/help) and the account sidebar (/account/help) so both look the same.
 * The guided tour belongs to a site, so only the site page offers it.
 */
export function HelpContent({ name, email, tour }: { name: string; email: string; tour: boolean }) {
  const card = "rounded-xl border border-border bg-card p-5 transition-colors hover:border-brand-300";
  return (
    <div className="space-y-6">
      <PageHeader title="Help" subtitle="Learn how it works, or ask us." />

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">How AgenticSEO works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col items-center text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">{i + 1}</span>
              <span className="mt-2 font-semibold">{s.title}</span>
              <span className="text-sm text-muted-foreground">{s.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/docs/app/overview" className={card}>
          <div className="font-semibold">Help center</div>
          <div className="mt-1 text-sm text-muted-foreground">Guides for every page</div>
        </Link>
        <SupportCards name={name} email={email} layout="wide" />
      </div>
      <div className={`grid gap-4 ${tour ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <SupportCards name={name} email={email} layout="small" />
        {tour && <ShowTourCard />}
      </div>
    </div>
  );
}
