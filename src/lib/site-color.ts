import "server-only";
import sharp from "sharp";
import { getSiteIconPng } from "@/lib/site-icon-source";

export type SiteColor = { h: number; s: number; l: number };
export type SiteBrand = { color: SiteColor | null; logoPng: Buffer | null };

function rgbToHsl(r: number, g: number, b: number): SiteColor {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s, l };
}

/** The dominant (most saturated, most common) color of a favicon PNG, or null if there is none. */
async function dominantColor(png: Buffer): Promise<SiteColor | null> {
  const { data } = await sharp(png)
    .resize(32, 32, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Bucket pixels by hue, weighting by saturation, ignoring transparent / near-white / near-black / grey pixels.
  const buckets = new Array(36).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (c.s < 0.25 || c.l < 0.12 || c.l > 0.92) continue;
    buckets[Math.floor(c.h / 10) % 36] += c.s;
  }
  const best = buckets.indexOf(Math.max(...buckets));
  if (buckets[best] <= 0) return null;
  // Average the pixels in the winning hue bucket for the real shade.
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (c.s < 0.25 || c.l < 0.12 || c.l > 0.92) continue;
    if (Math.floor(c.h / 10) % 36 !== best) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  return n ? rgbToHsl(r / n, g / n, b / n) : null;
}

/** Parses a CSS color ("#rgb", "#rrggbb", "rgb(r, g, b)") into HSL, or null. */
export function parseCssColor(v: string): SiteColor | null {
  const t = v.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    return rgbToHsl(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
  }
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(t);
  if (rgb) return rgbToHsl(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]));
  return null;
}

/**
 * The site's own theme color: the <meta name="theme-color"> its homepage declares. Null if the page cannot be read or declares none.
 * Read fresh each time, like the favicon.
 */
export async function getThemeColor(host: string): Promise<SiteColor | null> {
  try {
    const res = await fetch(`https://${host}/`, { headers: { "user-agent": "AgenticSEO-Bot/1.0 (+brand)" }, redirect: "follow", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 200_000);
    const tag = html.match(/<meta[^>]*name=["']theme-color["'][^>]*>/i)?.[0];
    const value = tag?.match(/content=["']([^"']+)["']/i)?.[1];
    return value ? parseCssColor(value) : null;
  } catch {
    return null;
  }
}

/**
 * The site's logo (its own icon, as a PNG) and its brand color: the homepage theme color when it declares one, otherwise the
 * dominant color of the icon. Both null if unreadable. Read fresh each time, never cached.
 */
export async function getSiteBrand(host: string): Promise<SiteBrand> {
  let logoPng: Buffer | null = null;
  let color: SiteColor | null = null;
  try {
    logoPng = await getSiteIconPng(host);
    if (logoPng) color = await dominantColor(logoPng);
  } catch {
    // Fall through: no logo, no favicon color.
  }
  const theme = await getThemeColor(host);
  return { color: theme ?? color, logoPng };
}

/** The dominant color of the site's favicon, or null if it can't be read. */
export async function getSiteColor(host: string): Promise<SiteColor | null> {
  return (await getSiteBrand(host)).color;
}
