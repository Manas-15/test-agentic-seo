export type DemoImage = { id: string; src: string; alt: string; caption: string };

/** Built-in starter images. Used as the hero image when an article has no image of its own. */
export const DEMO_IMAGES: DemoImage[] = [
  {
    id: "dashboard",
    src: "/demo-images/dashboard.svg",
    alt: "Line and bar chart of weekly AI mention rate rising over eight weeks",
    caption: "Mention rate by week across ChatGPT and Gemini",
  },
  {
    id: "ai-answer",
    src: "/demo-images/ai-answer.svg",
    alt: "A buyer question and an AI answer that cites a source",
    caption: "An AI answer that cites your product guide",
  },
  {
    id: "checklist",
    src: "/demo-images/checklist.svg",
    alt: "Publishing checklist with four steps, three done",
    caption: "Research, write, add images, publish and measure",
  },
];

/** Picks a demo image for a key (for example an article slug), so the same article always gets the same image. */
export function demoImageFor(key: string): DemoImage {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return DEMO_IMAGES[hash % DEMO_IMAGES.length];
}
