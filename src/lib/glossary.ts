// One definition for every metric term the articles use. The writer and the QA reviewer both read it,
// so an article for new readers uses the same words, with the same meaning, everywhere.

export const GLOSSARY: { term: string; meaning: string }[] = [
  { term: "SEO", meaning: "Search engine optimization: getting pages to rank in Google and Bing results." },
  { term: "AEO", meaning: "Answer engine optimization: getting your content used as the direct answer in search and AI answers." },
  { term: "GEO", meaning: "Generative engine optimization: getting your brand named or cited in AI answers from ChatGPT, Gemini and Google AI Overviews." },
  { term: "Run", meaning: "One time you send a prompt to an AI engine." },
  { term: "Mention", meaning: "An AI answer names your brand." },
  { term: "Citation", meaning: "An AI answer links to one of your pages." },
  {
    term: "Mention rate",
    meaning: "The share of runs in which the answer names OR cites your brand: runs that name or cite you divided by total runs. This is the only rate the article uses for 'how often you show up'.",
  },
  { term: "Cited runs", meaning: "Runs in which the answer links to your site. A stricter count than mentions." },
  { term: "Competitor share", meaning: "How often each rival appears for the same prompt, as a share of runs." },
  { term: "Cited domains", meaning: "The other websites an AI answer uses as sources." },
];

/** Terms the articles must not use, because they sound like another metric. */
export const FORBIDDEN_TERMS = ["share of voice", "answer share"];

/** The glossary as text for the brief. Empty when there is nothing to add. */
export function glossaryText(): string {
  return [
    "## Glossary (use these exact meanings. Define a term only if the article uses it, and only once. Do not define terms the article does not use)",
    ...GLOSSARY.map((g) => `- **${g.term}:** ${g.meaning}`),
    `Do not use these terms, because they are not defined here: ${FORBIDDEN_TERMS.map((t) => `"${t}"`).join(", ")}. Use "mention rate" or "competitor share" instead.`,
  ].join("\n");
}
