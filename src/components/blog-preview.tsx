import type { FaqItem } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { SiteIcon } from "@/components/site-icon";
import { fmtDate } from "@/lib/date-format";

/** A stable colour for the customer's site when its favicon is missing. */
function hueFor(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export type BlogPreviewProps = {
  title: string;
  excerpt: string;
  html: string;
  faq: FaqItem[];
  siteName: string;
  siteHost: string;
  createdAt: Date;
  hero?: { src: string; alt: string; caption?: string };
};

/** Gives each h2 an id and returns the list for the table of contents. */
function withHeadingIds(html: string) {
  const toc: { id: string; text: string }[] = [];
  const out = html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (_m, attrs: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "").trim();
    const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `section-${toc.length + 1}`;
    toc.push({ id, text });
    return `<h2${attrs} id="${id}">${inner}</h2>`;
  });
  return { html: out, toc };
}

/**
 * Blog-style page for previewing an article, as it will read on the customer's site. Their icon and name sit on the left,
 * with the table of contents; the article takes the rest of the width. This is an approximation: their own theme may differ.
 */
export function BlogPreview({ title, excerpt, html, faq, siteName, siteHost, createdAt, hero }: BlogPreviewProps) {
  const date = fmtDate(createdAt);
  const words = html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 230));
  const body = withHeadingIds(html);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="grid min-h-screen grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-6 border-b p-6 md:sticky md:top-0 md:h-screen md:overflow-y-auto md:border-r md:border-b-0">
          <div className="flex items-center gap-3">
            <SiteIcon host={siteHost} name={siteName} hue={hueFor(siteHost)} />
            <div className="min-w-0 space-y-0.5 text-sm">
              <div className="truncate font-medium">{siteName}</div>
              <div className="truncate text-muted-foreground">{siteHost}</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Preview. Your site&apos;s theme may change fonts and spacing.</p>
          <Separator />
          {body.toc.length > 0 && (
            <nav aria-label="Table of contents" className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">On this page</div>
              <ol className="space-y-2 text-sm">
                {body.toc.map((item) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="text-muted-foreground hover:text-foreground">
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <Badge variant="outline">Preview · not published</Badge>
        </aside>

        <article className="min-w-0 px-6 py-10 md:px-12 md:py-14">
          <Badge variant="secondary">Article</Badge>
          <h1 className="mt-4 max-w-4xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{title}</h1>
          {excerpt && <p className="mt-4 max-w-4xl text-lg leading-relaxed text-muted-foreground">{excerpt}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">By {siteName}</span>
            <span aria-hidden>·</span>
            <time dateTime={createdAt.toISOString()}>{date}</time>
            <span aria-hidden>·</span>
            <span>{minutes} min read</span>
          </div>

          {hero && (
            <figure className="mt-8 overflow-hidden rounded-xl border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.src} alt={hero.alt} className="aspect-[1200/630] w-full object-cover" />
              {hero.caption && <figcaption className="border-t px-4 py-2 text-xs text-muted-foreground">{hero.caption}</figcaption>}
            </figure>
          )}

          <Separator className="my-8" />

          <div className="prose-site" dangerouslySetInnerHTML={{ __html: body.html }} />

          {faq.length > 0 && (
            <section className="mt-12 space-y-6">
              <h2 className="text-2xl font-bold tracking-tight">Frequently asked questions</h2>
              {faq.map((f) => (
                <div key={f.question} className="space-y-1">
                  <h3 className="font-semibold">{f.question}</h3>
                  <p className="text-muted-foreground">{f.answer}</p>
                </div>
              ))}
            </section>
          )}
        </article>
      </div>
    </main>
  );
}
