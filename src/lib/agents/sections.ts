// Section-level rewrites: the writer rewrites only the sections that QA flagged and the rest of the draft is kept as it is.

export type Section = { heading: string; text: string };

/** Splits a markdown body at its H2 headings. The part before the first H2 has heading "". */
export function splitSections(body: string): Section[] {
  const out: Section[] = [];
  let cur: Section = { heading: "", text: "" };
  for (const line of body.split("\n")) {
    if (/^## /.test(line)) {
      out.push(cur);
      cur = { heading: line.trim(), text: `${line}\n` };
    } else {
      cur.text += `${line}\n`;
    }
  }
  out.push(cur);
  return out.filter((s) => s.heading || s.text.trim());
}

export function joinSections(sections: Section[]): string {
  return `${sections.map((s) => s.text).join("").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

const keyOf = (heading: string) =>
  heading
    .replace(/^##\s+/, "")
    .replace(/[*_`#]/g, "")
    .trim()
    .toLowerCase();

/**
 * The section indexes that the QA fixes point at, or null when a fix cannot be tied to one section
 * (article-wide or meta fixes, or no matching heading). Null means: rewrite the whole article.
 */
export function findSectionsFor(sections: Section[], fixes: string[]): number[] | null {
  if (fixes.length === 0) return null;
  const hit = new Set<number>();
  for (const fix of fixes) {
    if (/\b(title|meta|slug|faq|schema|excerpt)\b/i.test(fix)) return null;
    const text = fix.toLowerCase();
    let found = false;
    sections.forEach((s, i) => {
      const key = keyOf(s.heading);
      if (key && text.includes(key)) {
        hit.add(i);
        found = true;
      }
    });
    if (!found) return null;
  }
  return [...hit].sort((a, b) => a - b);
}

/** Reads the <section>...</section> blocks of the writer's answer. Each starts with its heading line. */
export function parseSectionAnswer(raw: string): { heading: string; text: string }[] {
  return [...raw.matchAll(/<section>\s*([\s\S]*?)\s*<\/section>/gi)].map((m) => {
    const inner = m[1].trim();
    return { heading: inner.split("\n")[0].trim(), text: `${inner}\n` };
  });
}

/** Puts the rewritten sections in place. Null when the answer does not match the targets exactly. */
export function applySections(sections: Section[], targets: number[], replaced: { heading: string; text: string }[]): Section[] | null {
  if (replaced.length !== targets.length) return null;
  const out = sections.map((s) => ({ ...s }));
  for (const i of targets) {
    const want = keyOf(sections[i].heading);
    const match = replaced.find((r) => keyOf(r.heading) === want);
    if (!match) return null;
    out[i] = { heading: sections[i].heading, text: match.text };
  }
  return out;
}

// ---- Patches: the writer returns only the edits (changed sections, new sections, changed meta) and the rest of the draft stays byte for byte. ----

export type Patch = {
  /** Existing sections, rewritten in full. Each starts with its exact heading line. */
  replace: Section[];
  /** The text before the first H2, rewritten in full. */
  intro?: string;
  /** New sections. `after` is TOP (after the intro), END, or the heading of the section to follow. */
  add: { after: string; text: string }[];
  /** Changed meta fields only. */
  meta: Record<string, unknown>;
};

/** Reads <section>, <add after="..."> and <meta> blocks. Anything else in the answer is ignored. */
export function parsePatchAnswer(raw: string): Patch {
  const replace = parseSectionAnswer(raw);
  const intro = raw.match(/<intro>\s*([\s\S]*?)\s*<\/intro>/i)?.[1];
  const add = [...raw.matchAll(/<add\s+after=["']([^"']*)["']\s*>\s*([\s\S]*?)\s*<\/add>/gi)].map((m) => ({ after: m[1].trim(), text: `${m[2].trim()}\n` }));
  let meta: Record<string, unknown> = {};
  const m = raw.match(/<meta>\s*([\s\S]*?)\s*<\/meta>/i);
  if (m) {
    try {
      const parsed = JSON.parse(m[1].replace(/^```(?:json)?|```$/g, "").trim());
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) meta = parsed as Record<string, unknown>;
    } catch {
      // A broken meta block is ignored; the body edits still apply.
    }
  }
  return { replace, add, meta, ...(intro ? { intro: `${intro.trim()}\n` } : {}) };
}

/** Number of edits in a patch. Zero means the writer changed nothing. */
export const patchSize = (p: Patch) => p.replace.length + p.add.length + Object.keys(p.meta).length + (p.intro ? 1 : 0);

/**
 * Applies the patch to the draft's sections. Null when a rewritten section does not match an existing heading
 * (the answer cannot be trusted, so the caller falls back to a full rewrite). An unknown `after` puts the section at the end.
 */
export function applyPatch(sections: Section[], patch: Patch): Section[] | null {
  let out = sections.map((s) => ({ ...s }));
  if (patch.intro) {
    if (out.length && !out[0].heading) out[0] = { heading: "", text: patch.intro };
    else out = [{ heading: "", text: patch.intro }, ...out];
  }
  for (const r of patch.replace) {
    const i = out.findIndex((s) => s.heading && keyOf(s.heading) === keyOf(r.heading));
    if (i < 0) return null;
    out[i] = { heading: out[i].heading, text: r.text };
  }
  for (const a of patch.add) {
    const text = a.text.endsWith("\n") ? a.text : `${a.text}\n`;
    const heading = text.split("\n")[0].trim();
    if (!/^## /.test(heading)) return null;
    // A section the draft already has is not added twice.
    if (out.some((s) => s.heading && keyOf(s.heading) === keyOf(heading))) continue;
    const key = a.after.toUpperCase();
    let at = out.length;
    if (key === "TOP") at = out.length && !out[0].heading ? 1 : 0;
    else if (key !== "END") {
      const i = out.findIndex((s) => s.heading && keyOf(s.heading) === keyOf(a.after));
      if (i >= 0) at = i + 1;
    }
    out = [...out.slice(0, at), { heading, text: `\n${text}\n` }, ...out.slice(at)];
  }
  return out;
}
