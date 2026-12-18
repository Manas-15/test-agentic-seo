import Link from "next/link";
import { CheckIcon, Sparkles } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { formatDate, pillarBySlug, PILLARS, type BlogMeta, type Doc } from "@/lib/content";
import { cn } from "@/lib/utils";

type Post = Doc<BlogMeta>;

const TYPE_LABEL: Record<string, string> = { listicle: "List", guide: "Guide", comparison: "Comparison", news: "News" };

/** Generated cover art: pillar gradient, grid pattern and the article type. No stock photos. */
export function Cover({ post, size = "md", className }: { post: Post; size?: "sm" | "md" | "lg"; className?: string }) {
  const pillar = pillarBySlug(post.meta.pillar) ?? PILLARS[0];
  return (
    <div className={cn("relative overflow-hidden rounded-xl border border-gray-200 bg-gradient-to-br text-gray-900", SOFT_TINT[pillar.slug] ?? SOFT_TINT["ai-visibility"], size === "lg" ? "aspect-[16/9]" : size === "md" ? "aspect-[16/10]" : "aspect-[4/3]", className)}>
      <div
        className="absolute inset-0 opacity-25"
        style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)", backgroundSize: "28px 28px" }}
      />
      <div className="absolute -right-10 -top-10 size-48 rounded-full bg-white/15 blur-2xl" />
      <div className="relative flex h-full flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-600 ring-1 ring-gray-200">{TYPE_LABEL[post.meta.type] ?? "Article"}</span>
          <LogoMark className="size-6" />
        </div>
        {size !== "sm" && (
          <div className={cn("font-bold leading-tight tracking-tight drop-shadow-sm", size === "lg" ? "text-2xl sm:text-3xl" : "text-lg")}>{post.meta.keyword ?? pillar.name}</div>
        )}
      </div>
    </div>
  );
}

/**
 * Cover for an article page: the question people type into AI (the article's keyword) and the answer the article gives.
 * It fills the space that a plain gradient leaves empty, and it shows what the article is for. Same colors as Cover.
 */
// Soft pastel tints per topic, in the style of the Supademo blog: quiet color, dark text, a light panel on top.
const SOFT_TINT: Record<string, string> = {
  "ai-visibility": "from-brand-100 via-brand-50 to-white",
  tools: "from-sky-100 via-brand-50 to-white",
  "saas-seo": "from-emerald-100 via-teal-50 to-white",
  analytics: "from-amber-100 via-orange-50 to-white",
  "content-automation": "from-slate-200 via-brand-50 to-white",
};

/** Which cover an article gets: A, B or C. Fixed per article, so each cover's engagement can be compared. */
export function coverGroup(slug: string): "A" | "B" | "C" {
  const h = [...slug].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return (["A", "B", "C"] as const)[h % 3];
}

/** Cover for an article page and the blog cards: the question people type into AI and the answer, in one of three designs. */
export function AnswerCover({ post, className }: { post: Post; className?: string }) {
  const group = coverGroup(post.slug);
  const pillar = pillarBySlug(post.meta.pillar) ?? PILLARS[0];
  const raw = (post.meta.keyword || post.meta.title).trim().replace(/\b(ai|seo|geo|aeo|qa|cms|ga4)\b/gi, (w) => w.toUpperCase());
  const question = `${raw.charAt(0).toUpperCase()}${raw.slice(1)}?`;
  const type = TYPE_LABEL[post.meta.type] ?? "Article";

  if (group === "A") {
    // Bold headline on a vivid green mesh.
    return (
      <div data-cover="A" className={className}>
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-brand-700 text-white">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,#a5b4fc_0%,transparent_45%),radial-gradient(circle_at_10%_95%,#7c3aed_0%,transparent_50%),radial-gradient(circle_at_60%_60%,#38bdf8_0%,transparent_40%)] opacity-90" />
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
          <div className="relative flex h-full flex-col p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide backdrop-blur">AgenticSEO · {type}</span>
              <LogoMark className="size-7" />
            </div>
            <div className="flex flex-1 items-center justify-center px-2 text-center">
              <div className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] drop-shadow-sm sm:text-5xl">{question}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (group === "C") {
    // The question as a headline, with three check marks: named, cited, and the next step.
    const rows = ["Named in the answer", "Cited with a link", "Next: the page that closes the gap"];
    return (
      <div data-cover="C" className={className}>
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-white text-gray-900 ring-1 ring-gray-200">
          <div className="absolute -right-16 -top-16 size-64 rounded-full bg-emerald-200/60 blur-3xl" />
          <div className="absolute -bottom-16 -left-10 size-64 rounded-full bg-brand-200/70 blur-3xl" />
          <div className="relative flex h-full flex-col p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">AgenticSEO · {type}</span>
              <LogoMark className="size-6" />
            </div>
            <div className="grid flex-1 items-center gap-6 pb-4 sm:grid-cols-[1.25fr_1fr]">
              <div className="font-display text-3xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-4xl">{question}</div>
              <ul className="space-y-2 text-sm font-medium text-gray-700">
                {rows.map((r, i) => (
                  <li key={r} className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 ring-1 ring-gray-200">
                    <span className={`flex size-5 items-center justify-center rounded-full text-white ${i < 2 ? "bg-emerald-500" : "bg-amber-400"}`}>
                      {i < 2 ? <CheckIcon className="size-3.5" aria-hidden /> : <span className="text-[11px] font-bold">?</span>}
                    </span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // B: the question bubble and the article's answer, on a soft tint.
  return (
    <div data-cover="B" className={className}>
      <div className={cn("relative aspect-[16/9] overflow-hidden rounded-xl border border-gray-200 bg-gradient-to-br text-gray-900", SOFT_TINT[pillar.slug] ?? SOFT_TINT["ai-visibility"])}>
        <div
          className="absolute inset-0 opacity-60"
          style={{ backgroundImage: "linear-gradient(rgba(79,70,229,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(79,70,229,.06) 1px, transparent 1px)", backgroundSize: "32px 32px" }}
        />
        <div className="relative flex h-full flex-col p-5 sm:p-7">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-600 ring-1 ring-gray-200">AgenticSEO · {pillar.name}</span>
            <LogoMark className="size-6" />
          </div>
          <div className="flex flex-1 flex-col justify-center gap-3 pb-6">
            <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-gray-900 px-5 py-3 font-display text-xl font-semibold leading-snug tracking-tight text-white shadow-sm sm:text-2xl">
              {question}
            </div>
            <div className="max-w-[94%] rounded-2xl rounded-bl-sm border border-gray-200 bg-white px-5 py-4 text-sm leading-relaxed text-gray-700 shadow-sm sm:text-base">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand-600">
                <Sparkles className="size-3.5" aria-hidden /> The answer
              </div>
              <p className="line-clamp-2">{post.meta.description}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A row of articles that scrolls sideways, with a visible scroll bar and cards that snap into place.
 * Used for the latest comparisons and listicles, so readers can browse them without a long page.
 */
export function ScrollRail({ title, posts }: { title: string; posts: Post[] }) {
  if (!posts.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-end justify-between border-b-2 border-gray-900 pb-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">{title}</h2>
        <span className="text-xs text-gray-500">Scroll for more</span>
      </div>
      <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 [scrollbar-color:#a5b4fc_#f3f4f6] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-brand-300 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-gray-100">
        {posts.map((p) => (
          <article key={p.slug} className="w-[290px] shrink-0 snap-start sm:w-[320px]">
            <Link href={`/blog/${p.slug}`} tabIndex={-1}>
              <AnswerCover post={p} />
            </Link>
            <Kicker pillar={p.meta.pillar} />
            <h3 className="mt-1.5 font-semibold leading-snug text-gray-900 hover:text-brand-700">
              <Link href={`/blog/${p.slug}`}>{p.meta.title}</Link>
            </h3>
            <Byline post={p} className="mt-1" />
          </article>
        ))}
      </div>
    </section>
  );
}

export function Kicker({ pillar }: { pillar: string }) {
  const p = pillarBySlug(pillar);
  if (!p) return null;
  return (
    <Link href={`/blog/category/${p.slug}`} className="text-xs font-bold uppercase tracking-wider text-brand-600 hover:underline">
      {p.name}
    </Link>
  );
}

export function Byline({ post, className }: { post: Post; className?: string }) {
  return (
    <div className={cn("text-xs text-gray-500", className)}>
      {formatDate(post.meta.updated || post.meta.date)} · {post.minutes} min read
    </div>
  );
}

export function StoryCard({ post, variant = "default" }: { post: Post; variant?: "default" | "compact" | "row" }) {
  if (variant === "row")
    return (
      <article className="group grid grid-cols-[110px_1fr] gap-4">
        <Link href={`/blog/${post.slug}`} tabIndex={-1}>
          <Cover post={post} size="sm" />
        </Link>
        <div>
          <Kicker pillar={post.meta.pillar} />
          <h3 className="mt-1 font-semibold leading-snug text-gray-900 group-hover:text-brand-700">
            <Link href={`/blog/${post.slug}`}>{post.meta.title}</Link>
          </h3>
          <Byline post={post} className="mt-1" />
        </div>
      </article>
    );
  if (variant === "compact")
    return (
      <article className="group">
        <Kicker pillar={post.meta.pillar} />
        <h3 className="mt-1 font-semibold leading-snug text-gray-900 group-hover:text-brand-700">
          <Link href={`/blog/${post.slug}`}>{post.meta.title}</Link>
        </h3>
        <Byline post={post} className="mt-1" />
      </article>
    );
  return (
    <article className="group">
      <Link href={`/blog/${post.slug}`} tabIndex={-1}>
        <AnswerCover post={post} />
      </Link>
      <div className="mt-4">
        <Kicker pillar={post.meta.pillar} />
        <h3 className="mt-1.5 text-lg font-bold leading-snug tracking-tight text-gray-900 group-hover:text-brand-700">
          <Link href={`/blog/${post.slug}`}>{post.meta.title}</Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-gray-600">{post.meta.description}</p>
        <Byline post={post} className="mt-2" />
      </div>
    </article>
  );
}

/** Section bar under the masthead, like a newspaper's section links. */
export function SectionBar({ active }: { active?: string }) {
  return (
    <nav aria-label="Blog sections" className="border-y border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 text-sm">
        <Link href="/blog" className={cn("whitespace-nowrap rounded-full px-3 py-1.5", !active ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100")}>
          Top stories
        </Link>
        {PILLARS.map((p) => (
          <Link
            key={p.slug}
            href={`/blog/category/${p.slug}`}
            className={cn("whitespace-nowrap rounded-full px-3 py-1.5", active === p.slug ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100")}
          >
            {p.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Conversion card used in blog sidebars and inside articles. Keeps the brand-600 CTA. */
export function CtaCard({ title, text, href = "/waitlist", label = "Join the waitlist", className }: { title: string; text: string; href?: string; label?: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-brand-100 bg-gradient-to-br from-brand-50 to-white p-5 dark:border-primary/20 dark:from-primary/15 dark:to-card", className)}>
      <div className="flex items-center gap-2">
        <LogoMark className="size-6" />
        <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">AgenticSEO</span>
      </div>
      <div className="mt-3 font-bold leading-snug text-gray-900">{title}</div>
      <p className="mt-1.5 text-sm text-gray-600">{text}</p>
      <Link href={href} className="mt-4 inline-flex w-full items-center justify-center rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/85">
        {label}
      </Link>
      <p className="mt-2 text-center text-[11px] text-gray-500">Free plan · No AI key to set up</p>
    </div>
  );
}
