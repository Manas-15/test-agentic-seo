import sharp from "sharp";
import { loadCoverFonts } from "@/lib/cover-fonts";

/**
 * Blog cover and CTA images for the image library: the site's logo, site name, a category pill and the title on a light card.
 * Colors come from the site's own brand (see Brand), never from AgenticSEO's.
 */
const WIDTH = 1200;
const HEIGHT = 630;
const INK = "#0f172a";
const PAPER = "#f1f5f9";
const MUTED = "#64748b";
const FONT = "'Liberation Sans', Arial, Helvetica, sans-serif";

/** Colors derived from one brand color. `primary` carries white text; `deep` is its darker shade; `soft` a pale tint; `accent` a mid tint. */
export type Palette = { primary: string; deep: string; soft: string; accent: string };
/** The site's logo PNG (null = draw its initial on a tile) and palette. */
export type Brand = { palette: Palette; logoPng: Buffer | null };

export const NEUTRAL_PALETTE: Palette = { primary: "#334155", deep: "#1e293b", soft: "#e2e8f0", accent: "#94a3b8" };

export type BlogCoverInput = { title: string; brand: string; host: string; category?: string; look: Brand };

/** Splits a title into at most `lines` lines of about `max` characters. Long titles end with an ellipsis. */
export function wrapTitle(title: string, max = 22, lines = 3): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of title.trim().split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length > max && cur) {
      out.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] = out[lines - 1].slice(0, max - 1).trimEnd() + "…";
  }
  return out;
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function hsl(h: number, s: number, l: number): string {
  const sat = Math.min(1, Math.max(0, s));
  const light = Math.min(1, Math.max(0, l));
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Palette from a site's dominant color (hue/saturation/lightness, 0–1). Null gives the neutral palette. */
export function paletteFromColor(c: { h: number; s: number; l: number } | null): Palette {
  if (!c) return NEUTRAL_PALETTE;
  const s = Math.max(0.45, Math.min(c.s, 0.85));
  return {
    primary: hsl(c.h, s, 0.36),
    deep: hsl(c.h, s, 0.26),
    soft: hsl(c.h, Math.min(s, 0.6), 0.92),
    accent: hsl(c.h, s, 0.68),
  };
}

/** The site's logo inside a square at (x, y): its favicon, or a tile with the site name's initial when there is none. */
function markGroup(x: number, y: number, size: number, brandName: string, look: Brand) {
  if (look.logoPng) {
    return `<image x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${look.logoPng.toString("base64")}"/>`;
  }
  const initial = esc((brandName.trim()[0] || "?").toUpperCase());
  return `<g>
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.23}" fill="${look.palette.primary}"/>
    <text x="${x + size / 2}" y="${y + size * 0.68}" text-anchor="middle" font-family="${FONT}" font-size="${size * 0.5}" font-weight="700" fill="#ffffff">${initial}</text>
  </g>`;
}

/** Cover as SVG. Kept separate from the PNG step so the layout can be read on its own. */
export function blogCoverSvg({ title, brand, host, category, look }: BlogCoverInput): string {
  const p = look.palette;
  const label = (category?.trim() || "Blog").slice(0, 28);
  const pillWidth = 40 + label.length * 12;
  const titleLines = wrapTitle(title)
    .map((line, i) => `<tspan x="80" dy="${i === 0 ? 0 : 80}">${esc(line)}</tspan>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>
  <circle cx="1040" cy="120" r="230" fill="${p.soft}"/>
  <circle cx="1130" cy="520" r="150" fill="${p.accent}" fill-opacity="0.45"/>
  <rect x="860" y="330" width="260" height="170" rx="22" fill="#ffffff"/>
  ${markGroup(930, 352, 116, brand, look)}
  ${markGroup(80, 70, 56, brand, look)}
  <text x="160" y="110" font-family="${FONT}" font-size="30" font-weight="700" fill="${INK}">${esc(brand)}</text>
  <rect x="80" y="190" width="${pillWidth}" height="40" rx="20" fill="${p.soft}"/>
  <text x="${80 + pillWidth / 2}" y="217" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="700" fill="${p.deep}">${esc(label)}</text>
  <text y="310" font-family="${FONT}" font-size="66" font-weight="700" fill="${INK}">${titleLines}</text>
  <text x="80" y="580" font-family="${FONT}" font-size="22" fill="${MUTED}">${esc(host)}</text>
</svg>`;
}

/** PNG bytes for a blog cover, ready to store in the image library. */
export async function renderBlogCover(input: BlogCoverInput): Promise<Buffer> {
  loadCoverFonts();
  return sharp(Buffer.from(blogCoverSvg(input))).png().toBuffer();
}

export type CtaStyle = "indigo" | "dark" | "light";

/** Background, text and button colors for each CTA style, all taken from the site's palette. */
function ctaColors(style: CtaStyle, p: Palette) {
  if (style === "indigo") return { bg: p.primary, ink: "#ffffff", accent: p.soft, button: "#ffffff", buttonInk: p.deep };
  if (style === "dark") return { bg: INK, ink: "#ffffff", accent: p.accent, button: p.primary, buttonInk: "#ffffff" };
  return { bg: p.soft, ink: INK, accent: p.primary, button: p.primary, buttonInk: "#ffffff" };
}

export type CtaImageInput = { headline: string; button: string; brand: string; style: CtaStyle; look: Brand };

/** Call-to-action banner as SVG: headline, a button and the logo. Used at the end of articles. */
export function ctaImageSvg({ headline, button, brand, style, look }: CtaImageInput): string {
  const c = ctaColors(style, look.palette);
  const lines = wrapTitle(headline, 28, 2)
    .map((line, i) => `<tspan x="100" dy="${i === 0 ? 0 : 66}">${esc(line)}</tspan>`)
    .join("");
  const buttonWidth = 60 + button.length * 13;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${c.bg}"/>
  <circle cx="1080" cy="130" r="260" fill="${c.accent}" fill-opacity="0.18"/>
  <circle cx="1010" cy="540" r="170" fill="${c.accent}" fill-opacity="0.22"/>
  ${markGroup(100, 90, 48, brand, look)}
  <text x="164" y="124" font-family="${FONT}" font-size="26" font-weight="700" fill="${c.ink}">${esc(brand)}</text>
  <text y="318" font-family="${FONT}" font-size="60" font-weight="700" fill="${c.ink}">${lines}</text>
  <rect x="100" y="430" width="${buttonWidth}" height="72" rx="36" fill="${c.button}"/>
  <text x="${100 + buttonWidth / 2}" y="476" text-anchor="middle" font-family="${FONT}" font-size="28" font-weight="700" fill="${c.buttonInk}">${esc(button)}</text>
</svg>`;
}

export async function renderCtaImage(input: CtaImageInput): Promise<Buffer> {
  loadCoverFonts();
  return sharp(Buffer.from(ctaImageSvg(input))).png().toBuffer();
}
