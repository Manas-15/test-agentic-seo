// Renders a 1200x630 social cover (PNG) for a blog post promotion.
// Usage: node scripts/blog-promo-cover.mjs "<title>" "<output.png>" ["<kicker>"]
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Logo and palette follow the live site: the mark in src/components/logo.tsx
// and the light theme in src/app/globals.css.
const logoMark = `
  <defs>
    <linearGradient id="aseo-mark" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#3f9360"/>
      <stop offset="1" stop-color="#337046"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#aseo-mark)"/>
  <path d="M18 15h28a6 6 0 0 1 6 6v17a6 6 0 0 1-6 6H32l-9 8v-8h-5a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6z" fill="#fff"/>
  <path d="M32 19.5c1.1 6.2 4.3 9.4 10.5 10.5-6.2 1.1-9.4 4.3-10.5 10.5-1.1-6.2-4.3-9.4-10.5-10.5 6.2-1.1 9.4-4.3 10.5-10.5z" fill="#337046"/>`;

const [title, out, kicker = "AgenticSEO Blog"] = process.argv.slice(2);
if (!title || !out) {
  console.error('Usage: node scripts/blog-promo-cover.mjs "<title>" "<output.png>" ["<kicker>"]');
  process.exit(1);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Wrap the title into lines of roughly 22 characters.
function wrap(text, max = 22) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

const lines = wrap(title);
const titleSvg = lines
  .map((l, i) => `<text x="80" y="${320 + i * 84}" font-size="72" font-weight="700" fill="#1a3824" font-family="DejaVu Sans, Arial, sans-serif">${esc(l)}</text>`)
  .join("\n");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f7f6f2"/>
      <stop offset="1" stop-color="#eaf5ec"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="0" y="0" width="16" height="630" fill="#337046"/>
  <svg x="80" y="60" width="64" height="64" viewBox="0 0 64 64">${logoMark}</svg>
  <text x="160" y="103" font-size="34" font-weight="700" fill="#1a3824" font-family="DejaVu Sans, Arial, sans-serif">Agentic<tspan fill="#337046">SEO</tspan></text>
  <text x="80" y="190" font-size="30" font-weight="600" fill="#337046" font-family="DejaVu Sans, Arial, sans-serif">${esc(kicker.toUpperCase())}</text>
  ${titleSvg}
  <text x="80" y="570" font-size="30" font-weight="600" fill="#337046" font-family="DejaVu Sans, Arial, sans-serif">agenticseo.tools</text>
</svg>`;

mkdirSync(dirname(out), { recursive: true });
await sharp(Buffer.from(svg)).png().toFile(out);
console.log(out);
