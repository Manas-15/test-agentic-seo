// Ready-to-use blocks for a draft: a pricing table, pros and cons, and more. Client-safe.
// Copy a block, paste it into a review note (select the text in the draft, then add the note),
// and click "Rewrite and QA again". The writer puts the block in the right place and QA checks its facts.

export type DraftTemplate = {
  id: string;
  name: string;
  /** When to use it, in one line. */
  useWhen: string;
  /** Rules that keep the block helpful and passing QA. */
  tips: string[];
  markdown: string;
};

export const DRAFT_TEMPLATES: DraftTemplate[] = [
  {
    id: "pricing_table",
    name: "Pricing table",
    useWhen: "The reader asks what something costs or which plan to pick.",
    tips: [
      "The prices and limits below are examples. Replace them with your own, and make sure they are in the approved product facts (Settings > Business profile). QA fails numbers that are not there.",
      "Show one row per plan. Put the best fit for each plan in its own column, so readers can choose.",
      "Link the table to your official pricing page in the sentence under it.",
    ],
    markdown: `## Pricing at a glance

| Plan | Price | Best for | Main limit |
| --- | --- | --- | --- |
| Free | $0 | Trying the tool | 50 credits, valid for 7 days |
| Starter | $49 a month | One business or a few sites | 150 credits a month |
| Pro | $69 a month | Teams that publish every week | 300 credits a month |

Prices are as of the date on this page. See the [official pricing page](/pricing) for the latest.`,
  },
  {
    id: "pros_cons",
    name: "Pros and cons",
    useWhen: "The reader is choosing between options, or asks whether a tool is worth it.",
    tips: [
      "Give both sides. A list with only pros reads as an ad, and AI tools and readers discount it.",
      "Name a real limit in the cons, for example a missing feature or a price that is high for small teams.",
      "End with \"Best for\" so the reader can decide in one line.",
    ],
    markdown: `## Pros and cons

**Pros**

- The AI cost is included in the plan price, with no AI key and no separate AI bill
- Free plan: $0, no card, 50 credits valid for 7 days from sign-up

**Cons**

- Checks only ChatGPT and Gemini
- Does not guarantee that any AI engine will name or cite your business

Check every point against your approved product facts before you publish, and delete this line. Make each pro and con specific and checkable.

**Best for:** small teams that want to see their AI answer results every week.`,
  },
  {
    id: "comparison_table",
    name: "Comparison table",
    useWhen: "The article compares two or more products, plans or methods.",
    tips: [
      "Use the same rows for every option, so the reader can compare them across.",
      "Keep each cell to a few words. Put long explanations in the text under the table.",
      "Be fair to competitors: say where each one is the better choice.",
    ],
    markdown: `## How the options compare

| | Option A | Option B |
| --- | --- | --- |
| Best for | Teams that publish weekly | Solo writers |
| Setup time | About one hour | Under 15 minutes |
| Main trade-off | More features to learn | Fewer features |

Choose Option A if you publish every week. Choose Option B if you publish now and then.`,
  },
  {
    id: "steps",
    name: "Step-by-step list",
    useWhen: "The reader needs to do something in order, for example set up a tool.",
    tips: [
      "One action per step, starting with a verb.",
      "Name the screen or setting exactly as it appears in the product.",
      "Finish with what the reader should see when it worked.",
    ],
    markdown: `## How to set it up

1. Open **Settings** for your site.
2. Fill in the **Business profile**. Add your approved product facts.
3. Turn on the **weekly AI check** under **AI prompts**.
4. Save the settings and wait for the first AI prompts check to finish.

When it worked, the **AI prompts** section shows how often each prompt names your product.`,
  },
  {
    id: "faq",
    name: "FAQ block",
    useWhen: "The article should answer the questions people ask before they buy or try.",
    tips: [
      "Use 3 to 5 questions a buyer would type into ChatGPT or Google.",
      "Answer in 1 to 3 sentences. Start with the answer, not with a rephrase of the question.",
      "Do not repeat the TL;DR word for word.",
    ],
    markdown: `## FAQ

### Do I need an SEO background to use this?

No. The tool tells you what to change, step by step, and checks each change before it is published.

### How long before I see results?

Results depend on your product and your prompts. The weekly check shows the trend.

### Can I cancel at any time?

Yes. Plans renew monthly. You can cancel at any time.`,
  },
];
