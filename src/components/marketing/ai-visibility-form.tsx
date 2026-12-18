"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { Check, CircleCheck, CircleHelp, CircleMinus, Download, Loader2, Minus, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { checkVisibilityAction, needsLeadAction, type VisibilityState } from "@/app/(marketing)/tools/ai-visibility-report/actions";
import { emailProblem, firstNameProblem } from "@/lib/lead-check";
import { buildSections, type Status, type VisibilityCheck, type VisibilitySection } from "@/lib/ai-visibility-report";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import Link from "next/link";
import { ArrowRight, CreditCard } from "lucide-react";

/** Label for a 0 to 100 readiness score. Kept here, not in the server lib, so the client bundle never imports Node modules. */
/** Progress colour: red 0–50, orange 51–80, green 81–100. The PDF report uses the same cut-offs. */
function progressColor(percent: number): string {
  if (percent >= 81) return "#059669";
  if (percent >= 51) return "#d97706";
  return "#dc2626";
}

function scoreLabel(score: number): { label: string; className: string } {
  if (score >= 81) return { label: "Good", className: "text-emerald-600" };
  if (score >= 51) return { label: "Fair", className: "text-amber-600" };
  return { label: "Low", className: "text-red-600" };
}

const STATUS_ICON: Record<Exclude<Status, "na">, { Icon: typeof Check; className: string }> = {
  pass: { Icon: Check, className: "bg-emerald-100 text-emerald-700" },
  warn: { Icon: Minus, className: "bg-amber-100 text-amber-700" },
  fail: { Icon: X, className: "bg-red-100 text-red-700" },
};

function StatusIcon({ status }: { status: Status }) {
  if (status === "na") return <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400" aria-label="not checked" />;
  const { Icon, className } = STATUS_ICON[status];
  return (
    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${className}`} aria-label={status}>
      <Icon className="size-3.5" aria-hidden />
    </span>
  );
}

/** Circular progress for a 0 to 100 percentage. The number in the middle is the value. */
function PercentRing({ percent, color }: { percent: number; color: string }) {
  const r = 16;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <svg viewBox="0 0 40 40" className="size-12 shrink-0 -rotate-90" aria-hidden>
      <circle cx="20" cy="20" r={r} fill="none" stroke="#e5e7eb" strokeWidth="4" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(p / 100) * circ} ${circ}`} />
    </svg>
  );
}

function MetricTile({
  label,
  value,
  sub,
  help,
  ring,
}: {
  label: string;
  value: string;
  sub: string;
  help: string;
  ring?: { percent: number; color: string };
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`About ${label}`} className="text-gray-400 hover:text-gray-600">
                <CircleHelp className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-56">{help}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      {ring ? (
        <div className="mt-2 flex items-center gap-3">
          <div className="relative flex items-center justify-center">
            <PercentRing percent={ring.percent} color={ring.color} />
            <span className="absolute text-[10px] font-semibold" style={{ color: ring.color }}>{Math.round(ring.percent)}%</span>
          </div>
          <div className="text-2xl font-semibold text-gray-900">{value}</div>
        </div>
      ) : (
        <div className="mt-2 text-2xl font-semibold text-gray-900">{value}</div>
      )}
      <div className="mt-1 text-xs text-gray-500">{sub}</div>
    </div>
  );
}

/** Ring showing the share of passed, warning and failed checks in a section, like Mintlify's score rings. */
function ProgressRing({ pass, warn, fail }: { pass: number; warn: number; fail: number }) {
  const r = 9;
  const circ = 2 * Math.PI * r;
  const total = pass + warn + fail;
  let offset = 0;
  const segments = [
    { n: pass, color: "#10b981" },
    { n: warn, color: "#f59e0b" },
    { n: fail, color: "#ef4444" },
  ];
  return (
    <svg viewBox="0 0 24 24" className="size-7 shrink-0 -rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={r} fill="none" stroke="#e5e7eb" strokeWidth="3" />
      {total > 0 &&
        segments.map((seg) => {
          if (seg.n === 0) return null;
          const len = (seg.n / total) * circ;
          const el = (
            <circle
              key={seg.color}
              cx="12"
              cy="12"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="3"
              strokeDasharray={`${len} ${circ - len}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
    </svg>
  );
}

function SectionSummary({ checks }: { checks: VisibilityCheck[] }) {
  const measured = checks.filter((c) => c.status !== "na");
  if (measured.length === 0) return <span className="whitespace-nowrap text-sm text-gray-400">Not checked yet</span>;
  const pass = measured.filter((c) => c.status === "pass").length;
  const warn = measured.filter((c) => c.status === "warn").length;
  const fail = measured.filter((c) => c.status === "fail").length;
  return (
    <div className="flex items-center gap-4">
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 font-mono text-xs font-medium uppercase">
        {pass > 0 && (
          <span className="flex items-center gap-1.5 text-emerald-600">
            <CircleCheck className="size-4" aria-hidden /> {pass} passed
          </span>
        )}
        {fail > 0 && (
          <span className="flex items-center gap-1.5 text-red-600">
            <CircleMinus className="size-4" aria-hidden /> {fail} failed
          </span>
        )}
        {warn > 0 && (
          <span className="flex items-center gap-1.5 text-orange-600">
            <TriangleAlert className="size-4" aria-hidden /> {warn} warnings
          </span>
        )}
      </div>
      <ProgressRing pass={pass} warn={warn} fail={fail} />
    </div>
  );
}

/** Form and results for the AI visibility checker. The full report sits behind the waitlist. */
export function AiVisibilityForm({ initialRemaining, limit }: { initialRemaining: number; limit: number | null }) {
  const [state, action, pending] = useActionState<VisibilityState, FormData>(checkVisibilityAction, null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const r = state?.result;
  const remaining = state?.remaining ?? initialRemaining;
  const out = remaining <= 0;
  // Sign-up popup: opens only when a visitor clicks the button with no uses left.
  const [gateOpen, setGateOpen] = useState(false);
  // Lead gate: every check needs a first name and a real email. The check runs only after the form is sent.
  const [leadOpen, setLeadOpen] = useState(false);
  const [pendingSite, setPendingSite] = useState("");
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  useEffect(() => {
    if (state?.error) toast.error(state.error);
  }, [state]);

  const sections = r ? buildSections(r) : [];

  const [downloading, setDownloading] = useState(false);
  async function downloadReport() {
    if (!r) return;
    setDownloading(true);
    try {
      // Loaded on click, so the PDF library never ships with the page.
      const { buildReportPdf } = await import("@/lib/ai-visibility-report");
      const logo = await fetch("/email-logo.png")
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null);
      const blob = await buildReportPdf(r, new Date(), logo ? new Uint8Array(logo) : undefined);
      const host = r.origin.replace(/^https?:\/\//, "").replace(/[^a-z0-9.-]+/gi, "-");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ai-visibility-report-${host}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Your PDF report is downloading.");
    } catch {
      toast.error("Could not create the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  }
  const allChecks = sections.flatMap((s) => s.checks);
  const measured = allChecks.filter((c) => c.status !== "na");
  const passed = measured.filter((c) => c.status === "pass").length;
  // Same measure as the PDF's "AI readiness" row: pass rate of the AI readiness category.
  const readinessMeasured = measured.filter((c) => c.category === "AI readiness");
  const readinessPassed = readinessMeasured.filter((c) => c.status === "pass").length;
  const readinessPercent = readinessMeasured.length ? Math.round((readinessPassed / readinessMeasured.length) * 100) : 0;
  // Same rule as the PDF: share of the prompts that ran and named the business. 0 when the test did not run.
  const promptRan = r?.promptVisibility?.status === "done" ? r.promptVisibility.checks.filter((c) => !c.failed) : [];
  const promptPercent = promptRan.length ? Math.round((promptRan.filter((c) => c.named).length / promptRan.length) * 100) : 0;
  const fixes = measured.filter((c) => c.status !== "pass").sort((a, b) => (a.status === b.status ? 0 : a.status === "fail" ? -1 : 1));
  const score = r ? scoreLabel(r.score) : null;
  const isOpen = (title: string) => openSections[title] ?? false;
  const allOpen = sections.length > 0 && sections.every((s) => isOpen(s.title));
  const setAll = (value: boolean) => setOpenSections(Object.fromEntries(sections.map((s) => [s.title, value])));

  const renderSection = (s: VisibilitySection) => (
    <details
      key={s.title}
      open={isOpen(s.title)}
      onToggle={(e) => {
        const open = e.currentTarget.open;
        setOpenSections((prev) => (prev[s.title] === open ? prev : { ...prev, [s.title]: open }));
      }}
      className="group rounded-lg border border-gray-200 bg-white"
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 p-4 hover:bg-gray-50">
        <s.icon aria-hidden className="size-5 shrink-0 text-gray-500" />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-gray-900">{s.title}</div>
          <div className="text-xs text-gray-500">{s.help}</div>
        </div>
        <SectionSummary checks={s.checks} />
        <span aria-hidden className="text-gray-400 transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul className="divide-y divide-gray-100 border-t border-gray-200 px-4">
        {s.checks.map((c) => (
          <li key={c.label} className="py-3 text-sm">
            <div className="flex items-center gap-3">
            <StatusIcon status={c.status} />
            <span className={`flex-1 font-medium ${c.status === "na" ? "text-gray-400" : "text-gray-900"}`}>{c.label}</span>
            <span
              className={
                c.status === "pass"
                  ? "text-emerald-700"
                  : c.status === "warn"
                    ? "text-amber-700"
                    : c.status === "fail"
                      ? "text-red-700"
                      : "text-gray-400"
              }
            >
              {c.detail}
            </span>
            </div>
            {(c.status === "warn" || c.status === "fail") && c.fix && <p className="ml-9 mt-1 text-xs text-gray-600">Fix: {c.fix}</p>}
          </li>
        ))}
      </ul>
    </details>
  );

  return (
    <div className="space-y-8">
      <Dialog open={gateOpen} onOpenChange={setGateOpen}>
        <DialogContent className="max-w-md p-8">
          <div className="mb-4 flex size-10 items-center justify-center rounded-lg border border-brand-100 bg-brand-50 text-brand-700">
            <CreditCard className="size-5" aria-hidden />
          </div>
          <DialogTitle className="text-2xl font-semibold text-gray-900">
            You&apos;ve used your {limit ?? ""} free checks today
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm text-gray-600">
            Create a free account to run more AI visibility checks each day.
          </DialogDescription>
          <Link
            href="/waitlist"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-3 text-sm font-medium text-white hover:bg-brand-700"
          >
            Sign up for more credits
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </DialogContent>
      </Dialog>
      <Dialog open={leadOpen} onOpenChange={(open) => !pending && setLeadOpen(open)}>
        <DialogContent className="max-w-md p-8">
          <DialogTitle className="text-2xl font-semibold text-gray-900">Your scan report</DialogTitle>
          <DialogDescription className="mt-2 text-sm text-gray-600">
            We will send you a full report and a prompt on how to fix your documentation.
          </DialogDescription>
          <form
            action={action}
            onSubmit={(e) => {
              const problem = firstNameProblem(leadName) ?? emailProblem(leadEmail);
              if (problem) {
                e.preventDefault();
                toast.error(problem);
                return;
              }
              // The check runs from this submit. A refused check reopens the form with a toast.
              setLeadOpen(false);
            }}
            className="space-y-4"
          >
            <input type="hidden" name="site" value={pendingSite} readOnly />
            <label className="block text-sm font-medium text-gray-700">
              First name
              <input
                name="firstName"
                required
                maxLength={80}
                autoComplete="given-name"
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="First name"
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Email address
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-3 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? "Sending..." : "Send Report"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setLeadOpen(false)}
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              Go back
            </button>
          </form>
        </DialogContent>
      </Dialog>
      <form
        action={action}
        onSubmit={async (e) => {
          if (out) {
            e.preventDefault();
            setGateOpen(true);
            return;
          }
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const site = fd.get("site")?.toString() ?? "";
          // Only the first check of a domain asks for a name and email. Repeat checks of it run straight away.
          const needsLead = await needsLeadAction(site).catch(() => true);
          if (needsLead) {
            setPendingSite(site);
            setLeadOpen(true);
            return;
          }
          startTransition(() => action(fd));
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1 text-sm font-medium">
          Your website
          <input
            name="site"
            required
            placeholder="Enter a domain or website URL"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm disabled:bg-gray-50"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {pending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Checking...
              </span>
            ) : (
              "Check AI visibility"
            )}
          </button>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="Daily limit" className="flex items-center gap-1 text-sm text-gray-600">
                  {limit === null ? "Unlimited" : `${remaining}/${limit}`}
                  <CircleHelp className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-56">
                You can only use this tool a limited number of times per day. The numbers show your daily limit and how many uses remain.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </form>
      <p className="-mt-6 text-sm text-gray-600">
        For example: <span className="rounded bg-gray-100 px-1.5 py-0.5">example.com</span>{" "}
        <span className="rounded bg-gray-100 px-1.5 py-0.5">agenticseo.tools</span>
      </p>

      {r && score && (
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-gray-600">AI visibility readiness for {r.origin.replace(/^https?:\/\//, "")}</div>
              <button
                type="button"
                onClick={downloadReport}
                disabled={downloading}
                className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <Download className="size-4" aria-hidden />
                {downloading ? "Preparing PDF..." : "Download PDF report"}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <MetricTile
                label="Prompt visibility"
                value={`${promptPercent}%`}
                sub="Buyer prompts that name your business"
                ring={{ percent: promptPercent, color: progressColor(promptPercent) }}
                help="Share of the buyer prompts whose AI answer names your business. Shows 0% when the prompt test did not run."
              />
              <MetricTile
                label="AI readiness"
                value={`${readinessPercent}%`}
                sub={`${readinessPassed} of ${readinessMeasured.length} checks passed`}
                ring={{ percent: readinessPercent, color: progressColor(readinessPercent) }}
                help="Share of the AI readiness checks that pass: crawler access, page basics, structured data and llms.txt. Same figure as the PDF report."
              />
              <MetricTile
                label="Checks passed"
                value={`${passed} of ${measured.length}`}
                sub={`${allChecks.length - measured.length} not checked yet`}
                ring={{ percent: measured.length ? (passed / measured.length) * 100 : 0, color: progressColor(measured.length ? (passed / measured.length) * 100 : 0) }}
                help="Only checks this tool measures count. Checks marked Not checked yet are shown but not scored."
              />
              <MetricTile
                label="To fix"
                value={String(fixes.length)}
                sub={fixes.length === 0 ? "Nothing needs fixing" : "Listed in priority order below"}
                help="Checks that failed or only partly pass."
              />
            </div>
          </div>

          <div className="flex justify-end text-sm">
            <button
              type="button"
              onClick={() => setAll(!allOpen)}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50"
            >
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          </div>

          <details open className="group rounded-lg border border-gray-200 bg-white p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-gray-900">
              <span>Top fixes {fixes.length > 0 && <span className="font-normal text-gray-500">({fixes.length})</span>}</span>
              <span aria-hidden className="text-gray-400 transition-transform group-open:rotate-90">›</span>
            </summary>
            {fixes.length === 0 ? (
              <p className="mt-2 text-sm text-gray-600">Nothing to fix. Your site passes every check this tool measures.</p>
            ) : (
              <ol className="mt-3 divide-y divide-gray-200 text-sm">
                {fixes.map((c) => (
                  <li key={c.label} className="flex gap-3 py-3">
                    <StatusIcon status={c.status} />
                    <div>
                      <div className="font-medium text-gray-900">{c.label}</div>
                      <div className="text-gray-600">{c.fix}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </details>

          {/* <div className="space-y-3">{sections.map(renderSection)}</div>

          <p className="text-xs text-gray-500">
            Your score checks how ready the site is for AI search. It does not count how often ChatGPT or Google AI mention your brand.
          </p> */}
        </div>
      )}
    </div>
  );
}
