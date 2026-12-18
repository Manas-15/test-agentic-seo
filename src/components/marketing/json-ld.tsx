import { company, MARKETING_URL } from "@/lib/company";
import type { Faq } from "@/lib/content";

// Structured data (schema.org JSON-LD). Good hygiene for search and AI crawlers; it does not by itself earn AI citations.

export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export const abs = (path: string) => (path.startsWith("http") ? path : `${MARKETING_URL}${path}`);

export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.name,
    legalName: company.legalName,
    url: MARKETING_URL,
    logo: abs("/logo-mark.svg"),
  };
}

export function softwareLd(offers: { name: string; price: number }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: company.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: MARKETING_URL,
    description: "AI agents that check whether ChatGPT and Gemini name your brand, then write, fact-check and publish the pages that close the gap. The AI is included.",
    offers: offers.map((o) => ({ "@type": "Offer", name: o.name, price: o.price, priceCurrency: "USD" })),
  };
}

export function faqLd(faq: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

export function articleLd(a: { title: string; description: string; path: string; date: string; updated?: string; author: string; section?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    mainEntityOfPage: abs(a.path),
    datePublished: a.date,
    dateModified: a.updated || a.date,
    articleSection: a.section,
    image: abs(`${a.path}/opengraph-image`),
    author: { "@type": "Organization", name: a.author, url: MARKETING_URL },
    publisher: { "@type": "Organization", name: company.name, logo: { "@type": "ImageObject", url: abs("/logo-mark.svg") } },
  };
}
