import { CheckIcon } from "lucide-react";

// What the product does, in the words used across the site. No invented numbers or customer names.
const STEPS = [
  { title: "See the questions you lose", text: "The prompts people type into ChatGPT and Gemini, and whether those answers name you or a competitor." },
  { title: "Get pages that answer them", text: "Drafts written from your approved product facts, checked by a strict QA gate before anything is published." },
  { title: "Measure every week", text: "The agents ask the AI again each week, so you see what changed and what to fix next." },
];

/** The side panel on the sign-in and sign-up pages (the template's login showcase, with our content). */
export function AuthShowcase() {
  return (
    <div className="relative hidden overflow-hidden rounded-2xl bg-[#16122b] p-8 text-white lg:block">
      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" aria-hidden />
      <div className="relative">
        <p className="font-display text-sm font-semibold uppercase tracking-wide text-brand-200">Your weekly loop</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em]">Get cited in ChatGPT and Gemini</h2>
        <ol className="mt-8 space-y-6">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-brand-100">
                {i + 1}
              </span>
              <div>
                <div className="flex items-center gap-2 font-medium">
                  {s.title}
                  <CheckIcon className="size-4 text-lime-300" aria-hidden />
                </div>
                <p className="mt-1 text-sm leading-relaxed text-zinc-300">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-xs text-zinc-400">The AI is included in your plan, so you do not need an AI key.</p>
      </div>
    </div>
  );
}
