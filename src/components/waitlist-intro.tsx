// The left side of the early-access page: why access is limited and what happens next.
const STEPS = [
  { title: "Save your spot", text: "Leave your email. You will see your place in line right away." },
  { title: "We let people in a few at a time", text: "Small batches mean we can help every new account set up its pipeline." },
  { title: "Your invite arrives", text: "One email with a link that creates your account. No password to remember." },
];

export function WaitlistIntro() {
  return (
    <div>
      <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-800">Early access</span>
      <h1 className="mt-6 font-display text-5xl font-semibold leading-tight tracking-[-0.03em]">Get early access to AgenticSEO</h1>
      <p className="mt-5 max-w-md text-base leading-relaxed text-gray-600">
        We are opening AgenticSEO to a few people at a time, so each new account gets help setting up its pipeline. Save your spot and we email you when your turn comes.
      </p>
      <ol className="mt-8 space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{i + 1}</span>
            <div>
              <p className="font-medium">{s.title}</p>
              <p className="mt-1 text-sm text-gray-600">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
