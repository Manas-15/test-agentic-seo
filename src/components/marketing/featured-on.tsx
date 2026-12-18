import { listActiveBadges } from "@/lib/featured/store";

const MARQUEE_AFTER = 4;

type Badge = Awaited<ReturnType<typeof listActiveBadges>>[number];

function BadgeLink({ b, tabIndex }: { b: Badge; tabIndex?: number }) {
  return (
    // Plain <img>: badge images live on other sites, so they are not run through the image optimizer.
    <a href={b.href} target="_blank" rel={b.rel} tabIndex={tabIndex} className="block transition-opacity hover:opacity-80">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.imgSrc} alt={b.alt} width={b.width} height={b.height} loading="lazy" className="h-auto max-w-full" style={{ width: Math.min(b.width, 240) }} />
    </a>
  );
}

/** "Featured on" strip above the footer. Shows nothing when no badge is active; scrolls as a marquee when there are more than 4. */
export async function FeaturedOn() {
  const badges = await listActiveBadges().catch(() => []);
  if (badges.length === 0) return null;
  return (
    <section aria-labelledby="featured-on-heading" className="px-6 py-12">
      <div className="mx-auto max-w-6xl text-center">
        <h2 id="featured-on-heading" className="text-xs font-semibold uppercase tracking-widest text-brand-700">
          Featured on
        </h2>
        {badges.length > MARQUEE_AFTER ? (
          <div
            className="featured-marquee mt-6 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]"
          >
            <div className="featured-marquee-track">
              {[0, 1].map((copy) => (
                <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center gap-x-8 pr-8">
                  {badges.map((b) => (
                    <li key={b.id} className="shrink-0">
                      <BadgeLink b={b} tabIndex={copy === 1 ? -1 : undefined} />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        ) : (
          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-5">
            {badges.map((b) => (
              <li key={b.id}>
                <BadgeLink b={b} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
