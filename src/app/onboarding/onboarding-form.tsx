"use client";

import { useActionState, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { CheckIcon, Loader2 } from "lucide-react";
import { onboardingAction, onboardingAddCompetitorAction, onboardingCompetitorsAction, onboardingScanAction, onboardingSuggestAction, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { PLATFORMS, PLATFORM_LABEL, isPlatform } from "@/lib/platform";
import { PLANS } from "@/lib/pricing";
import type { CompetitorCandidate } from "@/lib/competitor-discovery";

const STEPS = ["Your website", "Your business", "Competitors", "Your plan", "Create"];

/** Business fields the business step shows. Keys match config.business. */
const FIELDS: { key: string; label: string; rows: number; help?: string }[] = [
  { key: "description", label: "What the business does", rows: 3, help: "One or two sentences. This is required." },
  { key: "audience", label: "Who buys it", rows: 2, help: "Roles, company size, industry." },
  { key: "products", label: "Products or services", rows: 2 },
  { key: "productFacts", label: "Facts from your site (pricing, features, platforms)", rows: 3, help: "Only what the AI found on your pages. Check it." },
  { key: "seedTopics", label: "Topics your buyers search for (optional)", rows: 2, help: "Comma separated." },
];

/** Filled by the AI too, saved with the site, and changed later in Settings. Not shown here to keep the step short. */
const HIDDEN_KEYS = ["prohibitedClaims", "voice", "bannedPhrases", "avoidTopics", "docPages"];
// competitors is chosen on its own step and written back to values.competitors.
const ALL_KEYS = [...FIELDS.map((f) => f.key), "competitors", ...HIDDEN_KEYS];

function SubmitCreate() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} className="bg-brand-600 text-white hover:bg-brand-700">
      {pending ? "Creating…" : "Create my site"}
    </Button>
  );
}

/**
 * Simple setup after sign-up. Reads the website, lets the AI fill in the business details, then creates the site.
 * The AI key is not asked here: an admin sets it for the platform.
 */
export function OnboardingForm() {
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiRan, setAiRan] = useState(false);
  const [filled, setFilled] = useState<string[]>([]);
  const [siteUrl, setSiteUrl] = useState("");
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState("");
  const [detected, setDetected] = useState<{ id: string; confidence: string; signals: string[] }>({ id: "", confidence: "", signals: [] });
  const [values, setValues] = useState<Record<string, string>>({});
  const [comps, setComps] = useState<CompetitorCandidate[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [compNote, setCompNote] = useState<string | null>(null);
  const [compLoading, setCompLoading] = useState(false);
  const [compLoaded, setCompLoaded] = useState(false);
  const [ownDomain, setOwnDomain] = useState("");
  const [addPending, startAdd] = useTransition();
  const [plan, setPlan] = useState("");
  // Set when the person tried to continue with no competitors. A second Continue goes ahead.
  const [noCompsAsked, setNoCompsAsked] = useState(false);
  const [finalState, formAction] = useActionState<FormState, FormData>(onboardingAction, null);

  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }));

  const readSite = () => {
    setError(null);
    if (!siteUrl.trim()) return setError("Enter your website address.");
    start(async () => {
      const r = await onboardingScanAction(siteUrl);
      if (!r.ok || !r.scan) return setError(r.message ?? "Could not read the website.");

      // The AI fills every empty business field from the pages. What the user already typed is kept.
      const ai = await onboardingSuggestAction(r.scan.url, values);
      const suggested = (ai.ok ? ai.suggestion?.business : undefined) as Record<string, string> | undefined;
      const next = { ...values };
      const found: string[] = [];
      for (const k of ALL_KEYS) {
        const text = suggested?.[k]?.trim() ?? "";
        if (!next[k]?.trim() && text) {
          next[k] = text;
          found.push(k);
        }
      }
      if (!next.description?.trim() && r.scan.description) {
        next.description = r.scan.description;
        found.push("description");
      }

      setValues(next);
      setFilled(found);
      setAiRan(ai.ok);
      setAiNote(ai.ok ? null : (ai.message ?? "The AI could not read your site. Fill in the details yourself."));
      setSiteUrl(r.scan.url);
      setName(r.scan.name);
      setDetected(r.scan.platform);
      setPlatform(r.scan.platform.id);
      const shown = FIELDS.filter((f) => next[f.key]?.trim()).length;
      setNotice(`We read ${r.scan.pagesRead} page${r.scan.pagesRead === 1 ? "" : "s"} of ${r.scan.url}${ai.ok ? ` and filled in ${shown} of ${FIELDS.length} business details.${shown < FIELDS.length ? " Add the rest below." : ""}` : "."}`);
      setStep(1);
    });
  };

  const next = () => {
    setError(null);
    if (step === 0) return readSite();
    if (step === 1) {
      if (!values.description?.trim()) return setError("Describe what the business does.");
      setStep(2);
      if (!compLoaded) loadCompetitors();
      return;
    }
    if (step === 2) {
      if (picked.size === 0 && !noCompsAsked) {
        setNoCompsAsked(true);
        return setError("You have not picked any competitors. Tracking competitors is a core part of AgenticSEO: it shows who ChatGPT recommends instead of you. Pick at least one, or press Continue again to skip.");
      }
      const chosen = comps.filter((c) => picked.has(c.domain));
      set("competitors", chosen.map((c) => `${c.name} - ${c.url}`).join("\n"));
      return setStep(3);
    }
    if (step === 3) {
      if (!plan) return setError("Choose a plan to continue.");
      setStep(4);
    }
  };

  const goBack = () => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };

  const loadCompetitors = () => {
    setCompLoading(true);
    setCompNote(null);
    onboardingCompetitorsAction(siteUrl, { description: values.description, audience: values.audience, products: values.products, competitors: values.competitors })
      .then((r) => {
        setComps((old) => [...r.competitors, ...old.filter((o) => !r.competitors.some((c) => c.domain === o.domain))]);
        setPicked((old) => new Set([...old, ...r.competitors.map((c) => c.domain)]));
        setCompNote(r.message ?? null);
        setCompLoaded(true);
      })
      .catch(() => setCompNote("We could not look up competitors. Add them yourself below."))
      .finally(() => setCompLoading(false));
  };

  const addOwn = () => {
    setError(null);
    if (!ownDomain.trim()) return;
    startAdd(async () => {
      const r = await onboardingAddCompetitorAction(ownDomain);
      if (!r.ok || !r.competitor) return setError(r.message ?? "Could not add that website.");
      const c = r.competitor;
      setComps((l) => (l.some((x) => x.domain === c.domain) ? l : [...l, c]));
      setPicked((p) => new Set(p).add(c.domain));
      setOwnDomain("");
    });
  };

  const togglePick = (domain: string) => {
    setNoCompsAsked(false);
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(domain)) n.delete(domain);
      else n.add(domain);
      return n;
    });
  };

  return (
    <div className={`w-full rounded-xl border border-gray-200 bg-white p-6 shadow-sm ${step === 3 ? "max-w-4xl" : "max-w-md"}`}>
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Step {step + 1} of {STEPS.length}
          </span>
          <span>{STEPS[step]}</span>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} className="mt-2 h-1.5" />
      </div>

      {notice && step >= 1 && (
        <p className="flex items-center gap-2 rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-800">
          <CheckIcon className="size-4" aria-hidden /> {notice}
        </p>
      )}

      {step === 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">What is your website?</h2>
          <p className="text-sm text-muted-foreground">We read your public pages to fill in the business details. Nothing is published.</p>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Website address</span>
            <Input value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="example.com" autoComplete="url" onKeyDown={(e) => e.key === "Enter" && next()} disabled={pending} />
          </label>
          {pending && (
            <div className="flex items-start gap-3 rounded-md border border-brand-100 bg-brand-50 p-4 text-sm text-brand-900" role="status">
              <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
              <div>
                <div className="font-medium">Reading your website</div>
                <div className="text-xs text-brand-800">We read your main pages, then the AI fills in the business details. This takes about 30 seconds.</div>
              </div>
            </div>
          )}
        </section>
      )}

      {step === 1 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Tell us about the business</h2>
          <p className="text-sm text-muted-foreground">
            {aiRan ? "The AI filled these in from your website. Check each one and change anything that is wrong." : "Fill in what describes your business. You can change everything in Settings."}
          </p>
          {aiNote && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">{aiNote}</p>}
          <label className="block">
            <span className="mb-1.5 flex items-center gap-2 text-sm font-medium">
              Website platform
              {detected.id && platform === detected.id && <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-800">Detected</span>}
            </span>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              disabled={pending}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Not sure</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {PLATFORM_LABEL[p]}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted-foreground">
              {detected.id
                ? `We think your site runs on ${isPlatform(detected.id) ? PLATFORM_LABEL[detected.id] : detected.id}. Change it if that is wrong.`
                : "We could not tell which platform your site uses. Choose it if you know."}
            </span>
          </label>
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1.5 flex items-center gap-2 text-sm font-medium">
                {f.label}
                {filled.includes(f.key) && <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-800">From your site</span>}
              </span>
              <Textarea rows={f.rows} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} disabled={pending} />
              {aiRan && !values[f.key]?.trim() ? (
                <span className="mt-1 block text-xs text-amber-700">Not found on your site. Add it here, or fill it in later in Settings.</span>
              ) : (
                f.help && <span className="mt-1 block text-xs text-muted-foreground">{f.help}</span>
              )}
            </label>
          ))}
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <div className="text-center">
            <h2 className="text-xl font-semibold tracking-tight">Select competitors</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose competing brands for in-depth analysis</p>
          </div>
          {compLoading ? (
            <div className="flex items-start gap-3 rounded-md border border-brand-100 bg-brand-50 p-4 text-sm text-brand-900" role="status">
              <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
              <div>
                <div className="font-medium">Finding your competitors</div>
                <div className="text-xs text-brand-800">We look for the brands buyers compare you with, then read their websites. This takes about 30 seconds.</div>
              </div>
            </div>
          ) : (
            <>
              {compNote && (
                <p className="flex items-center justify-between gap-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>{compNote}</span>
                  <button type="button" onClick={loadCompetitors} className="shrink-0 font-semibold underline">
                    Try again
                  </button>
                </p>
              )}
              {comps.length > 0 && (
                <ul className="max-h-96 divide-y divide-dashed overflow-y-auto rounded-lg border bg-gray-50/50">
                  {comps.map((c) => {
                    const on = picked.has(c.domain);
                    return (
                      <li key={c.domain}>
                        <label className="flex cursor-pointer gap-3 p-3">
                          <input type="checkbox" checked={on} onChange={() => togglePick(c.domain)} className="mt-1 size-4 shrink-0 accent-brand-600" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 text-sm font-medium">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={`/api/site-icon?host=${encodeURIComponent(c.domain)}`} alt="" width={16} height={16} className="size-4 rounded-sm" />
                              {c.name}
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{c.description}</span>
                            <span className="mt-0.5 block truncate text-xs text-blue-600">{c.url}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div>
                <span className="mb-1.5 block text-sm font-semibold">Add your own</span>
                <div className="flex gap-2">
                  <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-md border border-input bg-background text-sm">
                    <span className="border-r bg-gray-50 px-2.5 py-2 text-muted-foreground">https://</span>
                    <input
                      value={ownDomain}
                      onChange={(e) => setOwnDomain(e.target.value.replace(/^https?:\/\//i, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addOwn();
                        }
                      }}
                      placeholder="competitor.com"
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-2 outline-none"
                    />
                  </div>
                  <Button type="button" variant="outline" onClick={addOwn} disabled={addPending || !ownDomain.trim()}>
                    {addPending ? "Adding…" : "Add"}
                  </Button>
                </div>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                {picked.size} competitor{picked.size === 1 ? "" : "s"} selected
              </p>
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="space-y-5">
          <div className="text-center">
            <h2 className="text-2xl font-semibold tracking-tight">The best things in life are free</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose a plan to continue. The AI is included in every plan.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Plan">
            {PLANS.map((p) => {
              const on = plan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPlan(p.id)}
                  className={`relative flex flex-col rounded-xl border bg-white p-5 text-left transition-colors ${on ? "border-brand-600 ring-2 ring-brand-600" : "border-gray-200 hover:border-brand-300"}`}
                >
                  {p.recommended && <span className="mb-2 w-fit rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">Recommended</span>}
                  <span className="text-lg font-semibold">{p.name}</span>
                  <span className="mt-1 text-xs text-muted-foreground">{p.tagline}</span>
                  <span className="mt-3 text-3xl font-bold">
                    ${p.monthly}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">{p.unit === "forever" ? "free forever" : "/month"}</span>
                  </span>
                  <span className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-xs">
                    <span className="block font-semibold">
                      {p.credits} credits {p.creditsPeriod}
                    </span>
                    <span className="text-muted-foreground">
                      = {p.prompts} prompt checks or {p.articles} articles
                    </span>
                  </span>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <span className={`mt-4 rounded-md border px-3 py-2 text-center text-sm font-medium ${on ? "border-brand-600 bg-brand-600 text-white" : "border-gray-200"}`}>{on ? "Selected" : `Choose ${p.name}`}</span>
                </button>
              );
            })}
          </div>
          <p className="text-center text-xs text-muted-foreground">Prices in USD, before tax. 14-day money-back on your first payment.</p>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Ready</h2>
          <ul className="space-y-2 text-sm">
            {[
              `Your site ${name || ""} is set up with the details you gave us.`,
              `${picked.size} competitor${picked.size === 1 ? "" : "s"} will be tracked, on the ${PLANS.find((p) => p.id === plan)?.name ?? ""} plan.${plan === "starter" || plan === "pro" ? " You pay on the next screen." : ""}`,
              "AgenticSEO provides the AI model. Your agents use it for this site.",
              "You download each article as Markdown or HTML, with a preview, and publish it on your own site.",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(error || finalState?.message) && <p className="text-sm text-red-600">{error ?? finalState?.message}</p>}

      {step < 4 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          {step === 0 ? <span /> : (
            <Button type="button" variant="ghost" onClick={goBack} disabled={pending}>
              Back
            </Button>
          )}
          <Button type="button" size="lg" onClick={next} disabled={pending || (step === 2 && compLoading) || (step === 3 && !plan)} className="bg-brand-600 text-white hover:bg-brand-700">
            {step === 0 ? (pending ? "Reading…" : "Read my website") : step === 2 ? (noCompsAsked && picked.size === 0 ? "Continue without competitors" : "Next") : "Continue"}
          </Button>
        </div>
      )}

      {step === 4 && (
        <form action={formAction} className="flex items-center justify-between gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setStep(3)}>
            Back
          </Button>
          <div>
            <input type="hidden" name="siteUrl" value={siteUrl} />
            <input type="hidden" name="name" value={name} />
            <input type="hidden" name="plan" value={plan} />
            <input type="hidden" name="platform" value={platform} />
            <input type="hidden" name="platformDetected" value={detected.id} />
            <input type="hidden" name="platformConfidence" value={detected.confidence} />
            <input type="hidden" name="platformSignals" value={detected.signals.join("\n")} />
            {ALL_KEYS.map((k) => (
              <input key={k} type="hidden" name={k} value={values[k] ?? ""} />
            ))}
            <SubmitCreate />
          </div>
        </form>
      )}
    </div>
    </div>
  );
}
