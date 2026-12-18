export const DEFAULT_REL = "noopener noreferrer";
export const DEFAULT_WIDTH = 120;
export const DEFAULT_HEIGHT = 40;
export const REL_OPTIONS = [
  { value: "noopener noreferrer", label: "noopener, noreferrer" },
  { value: "noopener", label: "noopener" },
  { value: "noopener nofollow", label: "noopener, nofollow" },
  { value: "noopener noreferrer nofollow", label: "noopener, noreferrer, nofollow" },
];

/** True for inline markup like <svg …>…</svg>. */
export function isInlineSvg(value: string): boolean {
  return /^<svg[\s>][\s\S]*<\/svg>$/i.test(value.trim());
}

/** An <img>-ready address: inline SVG becomes a data address (an image never runs scripts), anything else is left as is. */
export function imageSrc(value: string): string {
  return isInlineSvg(value) ? `data:image/svg+xml;utf8,${encodeURIComponent(value.trim())}` : value;
}
