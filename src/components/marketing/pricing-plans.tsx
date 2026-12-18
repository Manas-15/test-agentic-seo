"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/marketing/slider";
import { CREDIT_COST, PLAN_CREDITS, PLAN_PRICE } from "@/lib/credits";
import type { Plan } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function PricingPlans({ plans }: { plans: Plan[] }) {
  return (
    <div>
      <div className="mx-auto mt-8 grid max-w-5xl gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id} className={cn("relative flex flex-col", p.recommended && "border-brand-500 shadow-lg ring-2 ring-brand-500")}>
            <CardHeader>
              {/* Inside the card: the card clips anything that sticks out past its edge. */}
              {p.recommended && <span className="mb-1 w-fit rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">Recommended</span>}
              <CardTitle className="text-lg">{p.name}</CardTitle>
              <CardDescription>{p.tagline}</CardDescription>
              <div className="pt-3">
                <span className="text-4xl font-bold tracking-tight text-gray-900">${p.monthly}</span>
                <span className="ml-1 text-sm text-gray-500">{p.monthly > 0 ? "/month" : ""}</span>
                <div className="h-5 text-xs text-gray-500">{p.monthly > 0 ? "Billed monthly" : "Free forever"}</div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 space-y-4">
              <div className="rounded-lg bg-gray-50 p-3 text-sm">
                <div className="font-semibold text-gray-900">
                  {p.credits} credits {p.creditsPeriod}
                </div>
                <div className="mt-0.5 text-xs text-gray-600">
                  = {p.prompts} prompt checks or {p.articles} articles
                </div>
              </div>
              <ul className="space-y-2 text-sm text-gray-700">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <CheckIcon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild size="lg" variant={p.recommended ? "default" : "outline"} className={cn("w-full", p.recommended && "bg-brand-600 text-white hover:bg-brand-700")}>
                <Link href={`/waitlist?plan=${p.id}`}>{p.cta}</Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Shows how many credits a month of work needs, and the cheapest plan that covers it. */
export function UsageEstimator() {
  const [prompts, setPrompts] = useState(60);
  const [articles, setArticles] = useState(8);
  const needed = prompts * CREDIT_COST.promptCheck + articles * CREDIT_COST.article;
  const plan = needed <= PLAN_CREDITS.starter ? "Starter" : needed <= PLAN_CREDITS.pro ? "Pro" : null;
  const price = plan === "Starter" ? PLAN_PRICE.starter : plan === "Pro" ? PLAN_PRICE.pro : null;
  return (
    <div className="grid gap-6 rounded-xl border border-gray-200 bg-white p-6 md:grid-cols-[1fr_280px]">
      <div className="space-y-5">
        <Slider label={`Prompt checks a month (${CREDIT_COST.promptCheck} credit each)`} value={prompts} min={0} max={300} step={5} onChange={setPrompts} />
        <Slider label={`New articles a month (${CREDIT_COST.article} credits each)`} value={articles} min={0} max={30} onChange={setArticles} />
      </div>
      <div className="rounded-lg bg-brand-50 p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-brand-700">Credits you need, per month</div>
        <div className="mt-3 text-3xl font-bold tabular-nums text-gray-900">{needed}</div>
        <div className="text-sm text-gray-600">credits</div>
        <div className="mt-3 text-lg font-semibold text-gray-900">{plan ? `${plan}, $${price} a month` : "More than Pro includes"}</div>
        <p className="mt-4 text-xs text-gray-600">
          {plan
            ? `${plan} gives ${plan === "Starter" ? PLAN_CREDITS.starter : PLAN_CREDITS.pro} credits a month. The AI for this work is included.`
            : `Pro gives ${PLAN_CREDITS.pro} credits a month. Contact us if you need more.`}
        </p>
      </div>
    </div>
  );
}
