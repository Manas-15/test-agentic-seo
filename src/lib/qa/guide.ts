// Plain-language help for every QA check and review area. Shown in the QA report so a first-time user
// knows what failed, why it matters, what to change and where. Client-safe: no server imports.

export type FixGuide = {
  /** What the check means, in one sentence a non-SEO person understands. */
  what: string;
  /** Why it matters for the article and for AI answers. */
  why: string;
  /** Exact steps to fix it in the editor. */
  steps: string[];
  /** Where the setting that controls it lives (site settings section id), if any. */
  setting?: { label: string; section: string };
};

export const CHECK_GUIDE: Record<string, FixGuide> = {
  em_dash: {
    what: "The draft uses long dashes (— or –).",
    why: "Long dashes are a common sign of AI-written text, and readers and editors notice them.",
    steps: ["Find each dash in the draft.", "Replace it with a full stop, a comma or a colon.", "Run QA again."],
  },
  meta_keyword: {
    what: "The meta title or meta description does not contain the target keyword.",
    why: "The meta title and description are what search engines and AI tools show as the page summary.",
    steps: [
      "Open the meta title and meta description fields in the editor.",
      "Add the target keyword once to each, in words a reader would use.",
      "Keep the meta title at 60 characters or fewer and the description under about 160.",
    ],
  },
  keyword_intro: {
    what: "The keyword does not appear in the first 100 words.",
    why: "An early mention tells readers and search engines what the article is about.",
    steps: ["Rewrite the first paragraph so the keyword appears once, naturally.", "Do not repeat it more than needed."],
  },
  tldr: {
    what: "There is no TL;DR (short summary) near the top.",
    why: "AI tools and readers look for a short answer at the top. The TL;DR gives it to them.",
    steps: ["Add a section called TL;DR right under the title.", "Write 2 to 3 sentences that answer the title question directly."],
  },
  faq: {
    what: "There is no FAQ section.",
    why: "FAQ questions match the questions people type into ChatGPT and Google.",
    steps: ["Add a section called FAQ near the end.", "Write 3 to 5 questions a buyer would ask, each with a short answer."],
  },
  headings: {
    what: "The article has fewer than 3 section headings (H2).",
    why: "Headings make the article easy to scan, and AI tools use them to find the right part of the page.",
    steps: ["Add H2 headings that describe each section.", "Use questions or clear labels, for example \"How much does it cost?\""],
  },
  no_h1: {
    what: "The body has a second H1 (main heading).",
    why: "The title is already the H1. A second one confuses search engines.",
    steps: ["Change the extra H1 to an H2, or delete it."],
  },
  word_count: {
    what: "The article is shorter than the minimum length.",
    why: "Thin articles rarely answer the question well enough to be quoted.",
    steps: [
      "Add the missing detail: steps, examples, a short comparison or the answer to a common question.",
      "Do not pad with filler. Each section should add a fact or an example.",
    ],
    setting: { label: "Minimum word count (QA rules)", section: "qa" },
  },
  cover: {
    what: "The article has no cover image.",
    why: "Every article shows a cover at the top. It is the image people see first in search and when the page is shared.",
    steps: ["Open the Images page and create a cover for this title, or pick one with Change cover on the draft."],
  },
  image_alt: {
    what: "Some images have no alt text.",
    why: "Alt text describes the image for screen readers and for search engines.",
    steps: ["Click each image in the editor.", "Write one short sentence describing what it shows."],
  },
  cta: {
    what: "There is no link to a conversion page (sign-up, pricing or demo).",
    why: "The article should lead readers to the next step.",
    steps: ["Add one link to the signup or pricing page near the end.", "Use the call to action text the site already uses."],
    setting: { label: "CTA links (Conversions)", section: "conversions" },
  },
  internal_links: {
    what: "The article links to fewer than 2 other pages on your site.",
    why: "Links between your pages help readers and search engines find related content.",
    steps: ["Link 2 to 4 related pages from your site where a reader would want more detail."],
  },
  reading_grade: {
    what: "The text is harder to read than the target reading level.",
    why: "Plain, short sentences are quoted more often and read more easily by non-experts.",
    steps: ["Split long sentences into two.", "Replace long or technical words with plain ones.", "Run QA again to see the new grade."],
    setting: { label: "Max reading grade (QA rules)", section: "qa" },
  },
  long_sentences: {
    what: "Some sentences are too long.",
    why: "Long sentences are hard to follow, especially on a phone.",
    steps: ["Split each long sentence at the point where a new idea starts.", "Aim for 20 words or fewer per sentence."],
  },
  external_links_allowed: {
    what: "The article links to sites that the brief does not list.",
    why: "The brief limits external links, so each one must be on its list.",
    steps: ["Remove each link that is not on the list, and keep its text as plain words.", "Run QA again."],
  },
  no_writer_notes: {
    what: 'The article body has a "Writer notes" section.',
    why: "The body is published as written. Notes can hold internal data such as clicks and impressions.",
    steps: ["Delete the Writer notes section from the draft.", "Run QA again."],
  },
  long_paragraphs: {
    what: "Some paragraphs are too long.",
    why: "Long blocks of text are skipped by readers.",
    steps: ["Break paragraphs longer than 3 to 4 sentences into two."],
  },
  banned_phrases: {
    what: "The draft uses a phrase on your banned list.",
    why: "Banned phrases are words your brand does not use, or that sound like AI writing.",
    steps: ["Find the phrase in the draft and rewrite the sentence in plain words."],
    setting: { label: "Banned words and phrases (Business profile)", section: "business" },
  },
  keyword_title: {
    what: "The keyword is missing from the title.",
    why: "The title is the first thing a reader and an AI tool see.",
    steps: ["Edit the title so it includes the keyword, in the way a buyer would search."],
  },
  title_seo: {
    what: "The title is too long or does not match the search question.",
    why: "Long titles get cut off in search results and in AI answers.",
    steps: ["Keep the title under about 60 characters.", "Put the main question or keyword near the start."],
  },
  meta_title: {
    what: "The meta title is missing or too long.",
    why: "The meta title is the headline shown in search results.",
    steps: ["Write a meta title under about 60 characters that includes the keyword."],
  },
  meta_description: {
    what: "The meta description is missing or too long.",
    why: "The meta description is the summary shown under the headline in search results.",
    steps: ["Write 120 to 160 characters that say what the reader gets."],
  },
  images: {
    what: "The article has no image, or fewer images than the rules ask for.",
    why: "Images make articles easier to scan. Screenshots of your product are also good proof.",
    steps: ["Add a screenshot or diagram where it helps the reader.", "Check the screenshot settings if images are not being made."],
    setting: { label: "Screenshots (Data services)", section: "services" },
  },
  placeholder_links: {
    what: "A link points to a placeholder address (for example example.com or #).",
    why: "Placeholder links are broken links once the article is published.",
    steps: ["Click each link listed in the QA detail.", "Replace it with the real page URL on your site."],
  },
  placeholder_text: {
    what: "The draft still has placeholder text such as [insert date] or [company].",
    why: "Placeholder text is visible to readers if it is published.",
    steps: ["Replace each bracketed placeholder with the real fact.", "If you do not have the fact, delete the sentence."],
  },
  canonical_host: {
    what: "Internal links use a different domain (www or not www) from your site.",
    why: "Mixed domains split your page authority between two addresses.",
    steps: ["Change each internal link to the domain shown in your general settings."],
    setting: { label: "Website address (General)", section: "general" },
  },
  claims_sourced: {
    what: "A paragraph uses words like privacy, security, data, retention or encryption, but has no link to your own pages.",
    why: "Readers and AI tools expect data claims to point to the page that backs them. A claim with no source looks like a guess.",
    steps: [
      "Find the paragraph named in the QA detail.",
      "If it describes how your product handles data, add a link to your privacy, security or help page, using the address from Official pages.",
      "If it only describes a feature and makes no data claim, reword it so it does not read as one. For example, say what the reader can do, not how their data is handled.",
      "Run QA again. The check looks for a link to your own pages, so a link fixes it.",
    ],
    setting: { label: "Official pages (Business profile)", section: "business" },
  },
  product_numbers: {
    what: "A product number (price, limit or count) is not in your approved product facts.",
    why: "A wrong price or limit is the most common reason a reader stops trusting an article.",
    steps: [
      "Find the number in the draft and check it on your pricing page.",
      "If it is correct, add it to the approved product facts.",
      "If not, correct the number in the draft.",
    ],
    setting: { label: "Approved product facts (Business profile)", section: "business" },
  },
  answer_first: {
    what: "The first paragraph does not answer the title question.",
    why: "AI tools quote the first answer they find. Answer first, detail after.",
    steps: ["Rewrite the first 2 to 3 sentences to answer the title question directly."],
  },
  product_image: {
    what: "The article has no image of your product.",
    why: "A real screenshot proves the product exists and shows what it does.",
    steps: ["Add a screenshot of the feature the article describes."],
    setting: { label: "Screenshots (Data services)", section: "services" },
  },
  varied_starts: {
    what: "Many sentences start with the same words.",
    why: "Repeated openings make text sound robotic, which readers notice.",
    steps: ["Vary the first word of the sentences that repeat it."],
  },
};

/** The AI review areas (8 scores out of 5 each). */
export const AREA_GUIDE: Record<string, FixGuide> = {
  intent: {
    what: "The article does not match what the searcher wants.",
    why: "If the article answers a different question, neither readers nor AI tools will use it.",
    steps: ["Write the answer to the exact question in the title, in the first paragraph.", "Remove sections that answer a different question."],
  },
  structure: {
    what: "The article is hard to follow.",
    why: "A clear order helps readers finish and helps AI tools find the answer.",
    steps: ["Put the answer first, then steps or details, then the FAQ.", "Give each section one job."],
  },
  voice: {
    what: "The text sounds generic or robotic.",
    why: "Readers trust a plain, specific voice more than marketing words.",
    steps: ["Replace vague claims with a specific example or number.", "Cut words like \"seamless\", \"robust\" or \"unlock\"."],
    setting: { label: "Voice and banned words (Business profile)", section: "business" },
  },
  seo: {
    what: "The keyword use is weak or forced.",
    why: "Keywords should read naturally. Stuffed keywords lower quality.",
    steps: ["Use the keyword in the title, first paragraph and one H2.", "Use related words elsewhere."],
  },
  accuracy: {
    what: "Some statements are unclear, wrong or not backed by your product facts.",
    why: "A wrong claim is the most damaging fault in an article about your product.",
    steps: ["Check each product claim against your website.", "Fix or delete any claim you cannot confirm."],
    setting: { label: "Approved product facts (Business profile)", section: "business" },
  },
  sources: {
    what: "Claims need a source or a link to your official page.",
    why: "Sourced claims are trusted by readers and quoted by AI tools.",
    steps: ["Link each product or pricing claim to your official page.", "Add a link to the source of any statistic."],
    setting: { label: "Official pages (Business profile)", section: "business" },
  },
  assets: {
    what: "Images, the call to action or the schema are missing or incomplete.",
    why: "Visuals and a clear next step make the page useful and convertible.",
    steps: ["Add a screenshot, a CTA link and an alt text for each image."],
    setting: { label: "CTA links (Conversions)", section: "conversions" },
  },
  readiness: {
    what: "The draft is not ready to publish yet.",
    why: "It is ready when the critical checks pass and the score is at the minimum.",
    steps: ["Fix every critical item first, then the required fixes.", "Run QA again."],
    setting: { label: "Min QA score (QA rules)", section: "qa" },
  },
};

export const GENERIC_FIX: FixGuide = {
  what: "This check did not pass.",
  why: "It affects how well the article reads and how it performs.",
  steps: ["Read the detail in the report.", "Fix the text in the editor.", "Run QA again."],
};

export function guideFor(id: string): FixGuide {
  return CHECK_GUIDE[id] ?? GENERIC_FIX;
}

/** Link to the site settings section that controls a check. */
export function settingHref(siteId: string, section: string) {
  return `/sites/${siteId}/settings/${section}`;
}
