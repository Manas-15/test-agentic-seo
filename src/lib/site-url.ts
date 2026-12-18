/** Hosts that only exist on the machine that runs the app. They are never a real page of a customer's website. */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|[^.]+\.localhost)$/i;

export const isLocalHost = (hostname: string) => LOCAL_HOST.test(hostname);

/**
 * A page address that points at localhost, when the site itself is not on localhost, is moved onto the site's own address
 * (same path and query). It happens when a sitemap was read from a dev machine, or a copy of the data was loaded from one.
 * Any other address is returned unchanged.
 */
export function onSiteOrigin(siteUrl: string, url: string): string;
export function onSiteOrigin(siteUrl: string, url: string | null): string | null;
export function onSiteOrigin(siteUrl: string, url: string | null): string | null {
  if (!url) return url;
  try {
    const site = new URL(siteUrl);
    const page = new URL(url);
    if (isLocalHost(site.hostname) || !isLocalHost(page.hostname)) return url;
    return `${site.origin}${page.pathname}${page.search}${page.hash}`;
  } catch {
    return url;
  }
}
