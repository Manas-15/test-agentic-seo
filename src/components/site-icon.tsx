"use client";

import { useState } from "react";

/**
 * The site's icon: its favicon, from the public favicon service. If the site has none (or the service is down),
 * a tile with the site's first letter in a color picked for that site.
 */
export function SiteIcon({ host, name, hue }: { host: string; name: string; hue: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-card shadow-md ring-4 ring-card">
      {failed ? (
        <span className="flex size-full items-center justify-center text-xl font-semibold" style={{ background: `hsl(${hue} 85% 92%)`, color: `hsl(${hue} 70% 32%)` }}>
          {name.trim().charAt(0).toUpperCase() || "?"}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/site-icon?host=${encodeURIComponent(host)}`}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          className="size-10 object-contain"
          onError={() => setFailed(true)}
          // Google returns a 16px placeholder globe for a site with no icon, instead of an error. Show the letter instead.
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 16) setFailed(true);
          }}
        />
      )}
    </div>
  );
}
