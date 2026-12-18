import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Generated covers are SVG text turned into a PNG by sharp, which asks the operating system for fonts.
 * A server with no fonts draws empty boxes instead of letters, and the PNG keeps them for good.
 * So the renderer is pointed at the fonts shipped in assets/fonts before its first use.
 */
let ready = false;

export function loadCoverFonts(): void {
  if (ready) return;
  ready = true;
  try {
    const fonts = path.join(process.cwd(), "assets", "fonts");
    if (!fs.existsSync(path.join(fonts, "LiberationSans-Bold.ttf"))) return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agenticseo-fonts-"));
    const conf = path.join(dir, "fonts.conf");
    fs.writeFileSync(
      conf,
      `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${fonts}</dir><cachedir>${path.join(dir, "cache")}</cachedir></fontconfig>`,
    );
    process.env.FONTCONFIG_FILE = conf;
  } catch {
    // Keep going with the system fonts.
  }
}
