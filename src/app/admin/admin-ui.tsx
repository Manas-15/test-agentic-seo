import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/date-format";
import { creditDaysLeft, creditsExpired } from "@/lib/credits";

export function usd(n: number) {
  return `$${n.toFixed(n < 1 ? 3 : 2)}`;
}

/** Approximate USD to INR rate for admin figures. Update when the rate moves. */
export const USD_TO_INR = 88;

/** A USD amount converted to rupees, shortened from 1,000 up (e.g. ₹1k, ₹1.5k, ₹88k). */
export function inr(usdAmount: number) {
  const rupees = Math.round(usdAmount * USD_TO_INR);
  if (rupees >= 1000) {
    const k = (rupees / 1000).toFixed(1).replace(/\.0$/, "");
    return `₹${k}k`;
  }
  return `₹${rupees}`;
}

/** An account's credit balance in words, for the Accounts and Sites tables. */
export function creditsLine(r: { plan: string; credits: number; creditsExpireAt: Date | null }) {
  if (r.plan === "internal") return "Unlimited credits";
  if (r.plan === "free") {
    if (creditsExpired(r.creditsExpireAt)) return `${r.credits} credits (expired)`;
    const d = creditDaysLeft(r.creditsExpireAt);
    return `${r.credits} credits, ${d} day${d === 1 ? "" : "s"} left`;
  }
  return `${r.credits} credits left`;
}

export function day(d: Date | string | null | undefined) {
  if (!d) return "Never";
  return fmtDate(d);
}

export function StatCard({ title, value, hint, href }: { title: string; value: React.ReactNode; hint?: string; href?: string }) {
  const card = (
    <Card className={`h-full justify-between ${href ? "transition-colors hover:bg-accent/50" : ""}`}>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent>
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        </CardContent>
      ) : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
      {card}
    </Link>
  ) : (
    card
  );
}

export function PageHeader({ title, description, action, search }: { title: string; description?: string; action?: { href: string; label: string }; search?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {search || action ? (
        <div className="flex flex-wrap items-center gap-2">
          {search}
          {action ? (
        <Button asChild size="sm">
          <Link href={action.href}>
            <Plus className="size-4" />
            {action.label}
          </Link>
        </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function Tag({ children }: { children: React.ReactNode }) {
  return <Badge variant="secondary">{children}</Badge>;
}

export function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-8 text-center text-sm text-muted-foreground">
        {text}
      </td>
    </tr>
  );
}

export function CardTable({ title, description, action, children }: { title?: React.ReactNode; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      {/* The heading sits above the card, not inside it, so the card holds only the table. No heading row when there is no title or action. */}
      {title || action ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold leading-none">{title}</h2> : null}
            {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <Card className="gap-0 py-2">
        <div className="overflow-x-auto px-2">{children}</div>
      </Card>
    </section>
  );
}
