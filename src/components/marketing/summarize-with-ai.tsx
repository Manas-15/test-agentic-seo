import { abs } from "@/components/marketing/json-ld";
import { ChatGptMark, ClaudeMark } from "@/components/marketing/ai-marks";

/** The summary prompt sent to each assistant. Keeps the article URL and asks for a structured one-page summary. */
export function summaryPrompt(url: string) {
  return [
    `Create a one-page summary for ${url} in this format:`,
    "1. TL;DR: use the article's own TL;DR points as written, then add one sentence on why the article matters.",
    "2. Key takeaways: the main lessons, benefits and insights, and how each one is actionable.",
    "3. How this applies to me: a checklist of concrete, practical actions I can take based on the article.",
    `4. Explore next: up to 3 related posts from ${abs("/blog")} with a brief reason for each.`,
    "Be concise, structured and practical. Avoid fluff and unnecessary quotes.",
  ].join("\n");
}



function PerplexityMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
      <path fill="#22B8CD" fillRule="nonzero" d="M19.785 0v7.272H22.5V17.62h-2.935V24l-7.037-6.194v6.145h-1.091v-6.152L4.392 24v-6.465H1.5V7.188h2.884V0l7.053 6.494V.19h1.09v6.49L19.786 0zm-7.257 9.044v7.319l5.946 5.234V14.44l-5.946-5.397zm-1.099-.08l-5.946 5.398v7.235l5.946-5.234V8.965zm8.136 7.58h1.844V8.349H13.46l6.105 5.54v2.655zm-8.982-8.28H2.59v8.195h1.8v-2.576l6.192-5.62zM5.475 2.476v4.71h5.115l-5.115-4.71zm13.219 0l-5.115 4.71h5.115v-4.71z" />
    </svg>
  );
}

const ASSISTANTS = [
  { name: "ChatGPT", Mark: ChatGptMark, href: (q: string) => `https://chatgpt.com/?q=${q}` },
  { name: "Perplexity", Mark: PerplexityMark, href: (q: string) => `https://www.perplexity.ai/search/new?q=${q}` },
  { name: "Claude", Mark: ClaudeMark, href: (q: string) => `https://claude.ai/new?q=${q}` },
] as const;

/** "Summarize post with AI": icon links that open the article in an AI assistant with the summary prompt. */
export function SummarizeWithAi({ path }: { path: string }) {
  const prompt = encodeURIComponent(summaryPrompt(abs(path)));
  return (
    <nav aria-label="Summarize post with AI" className="text-sm">
      <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Summarize post with AI</div>
      <ul className="flex items-center gap-4">
        {ASSISTANTS.map(({ name, Mark, href }) => (
          <li key={name}>
            <a
              href={href(prompt)}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={`Summarize with ${name}`}
              title={`Summarize with ${name}`}
              className="flex size-9 items-center justify-center rounded-md text-gray-800 transition-colors hover:bg-gray-100"
            >
              <Mark />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
