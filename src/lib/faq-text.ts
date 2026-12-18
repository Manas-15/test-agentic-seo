import type { FaqItem } from "@/db/schema";

/** FAQ as editable text: blocks of "Q: question" and "A: answer", separated by an empty line. */
export function faqToText(faq: FaqItem[]) {
  return faq.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n");
}

/** Reads the text back. Blocks without both a question and an answer are dropped. At most 10 questions. */
export function parseFaqText(text: string): FaqItem[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => ({
      question: block.match(/^\s*Q:\s*(.*)$/m)?.[1]?.trim() ?? "",
      answer: block.match(/^\s*A:\s*([\s\S]*)$/m)?.[1]?.trim() ?? "",
    }))
    .filter((f) => f.question && f.answer)
    .slice(0, 10);
}

type SchemaNode = Record<string, unknown>;

/**
 * Brings the JSON-LD in line with a saved FAQ: replaces the FAQPage node (or adds one) and leaves the Article node in place,
 * with its dateModified updated. Returns null when nothing is left to describe.
 */
export function withFaqSchema(schemaJsonLd: Record<string, unknown> | null, faq: FaqItem[]): Record<string, unknown> | null {
  const graph = Array.isArray(schemaJsonLd?.["@graph"]) ? (schemaJsonLd!["@graph"] as SchemaNode[]) : [];
  const nodes = graph
    .filter((n) => n["@type"] !== "FAQPage")
    .map((n) => (n["@type"] === "Article" || n["@type"] === "HowTo" ? { ...n, dateModified: new Date().toISOString() } : n));
  if (faq.length) {
    nodes.push({
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  }
  if (nodes.length === 0) return null;
  return { "@context": "https://schema.org", "@graph": nodes };
}
