"use client";

import { useMemo, useState } from "react";

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";
type Kind = "faq" | "article" | "organization";

const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "faq", label: "FAQ page", hint: "For a page that answers questions. The questions and answers must appear on the page." },
  { id: "article", label: "Article", hint: "For a blog post or guide with a named author and a publish date." },
  { id: "organization", label: "Organization", hint: "For your company home page, so AI tools and search know who you are." },
];

/** Builds the JSON-LD object for the chosen type and reports which required fields are missing. */
export function buildSchema(kind: Kind, f: Record<string, string>) {
  if (kind === "faq") {
    const items = (f.faq ?? "")
      .split(/\r?\n/)
      .map((l) => l.split("|").map((p) => p.trim()))
      .filter(([q, a]) => q && a)
      .map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }));
    const missing = items.length === 0 ? ["at least one question and answer, separated by |"] : [];
    return { data: { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items }, missing };
  }
  if (kind === "article") {
    const data: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: f.headline,
      description: f.description || undefined,
      author: f.author ? { "@type": "Person", name: f.author } : undefined,
      datePublished: f.date || undefined,
      mainEntityOfPage: f.url || undefined,
    };
    const missing = [!f.headline && "headline", !f.author && "author name", !f.date && "publish date (YYYY-MM-DD)"].filter(Boolean) as string[];
    return { data, missing };
  }
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: f.name,
    url: f.url || undefined,
    logo: f.logo || undefined,
    sameAs: f.sameAs ? f.sameAs.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : undefined,
  };
  const missing = [!f.name && "company name", !f.url && "website address"].filter(Boolean) as string[];
  return { data, missing };
}

/** Builds JSON-LD markup in the browser. Nothing is sent to the server. */
export function SchemaForm() {
  const [kind, setKind] = useState<Kind>("faq");
  const [f, setF] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const set = (k: string) => (e: { target: { value: string } }) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  const { data, missing } = useMemo(() => buildSchema(kind, f), [kind, f]);
  const json = JSON.stringify(data, null, 2);
  const markup = `<script type="application/ld+json">\n${json}\n</script>`;
  const current = KINDS.find((k) => k.id === kind)!;

  async function copy() {
    try {
      await navigator.clipboard.writeText(markup);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-8">
      <div role="tablist" aria-label="Schema type" className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="tab"
            aria-selected={kind === k.id}
            onClick={() => setKind(k.id)}
            className={`rounded-full px-3.5 py-1.5 text-sm ${kind === k.id ? "bg-brand-600 text-white" : "border border-gray-300 text-gray-700 hover:bg-gray-50"}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-gray-600">{current.hint}</p>

      {kind === "faq" && (
        <label className="block text-sm font-medium">
          Questions and answers, one pair per line
          <textarea
            onChange={set("faq")}
            rows={6}
            className={inputClass}
            placeholder="How much does it cost? | Plans start with a free tier. See the pricing page for current limits."
          />
          <span className="mt-1 block text-xs font-normal text-gray-500">Separate the question and the answer with |.</span>
        </label>
      )}

      {kind === "article" && (
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">
            Headline
            <input onChange={set("headline")} className={inputClass} placeholder="How to check if ChatGPT recommends your business" />
          </label>
          <label className="block text-sm font-medium">
            Author name
            <input onChange={set("author")} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Publish date
            <input type="date" onChange={set("date")} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Page address (optional)
            <input onChange={set("url")} className={inputClass} placeholder="https://example.com/blog/post" />
          </label>
          <label className="block text-sm font-medium md:col-span-2">
            Short description (optional)
            <input onChange={set("description")} className={inputClass} />
          </label>
        </div>
      )}

      {kind === "organization" && (
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">
            Company name
            <input onChange={set("name")} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Website address
            <input onChange={set("url")} className={inputClass} placeholder="https://example.com" />
          </label>
          <label className="block text-sm font-medium">
            Logo address (optional)
            <input onChange={set("logo")} className={inputClass} placeholder="https://example.com/logo.png" />
          </label>
          <label className="block text-sm font-medium">
            Profile links (optional, one per line)
            <textarea onChange={set("sameAs")} rows={3} className={inputClass} placeholder="https://www.linkedin.com/company/example" />
          </label>
        </div>
      )}

      {missing.length > 0 && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Still needed: {missing.join(", ")}.</p>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Your markup</h2>
          <button type="button" onClick={copy} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50">
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-gray-950 p-4 text-xs leading-relaxed text-gray-100">{markup}</pre>
        <p className="text-xs text-gray-500">
          Paste this into the head of the page. Google&apos;s Rich Results Test and the schema.org validator can confirm it parses. Only mark up content that
          is visible on the page.
        </p>
      </div>
    </div>
  );
}
