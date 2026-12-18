import "server-only";
import type { Browser } from "playwright";
import type { ScreenshotProvider, SiteConfig, SiteSecrets } from "@/lib/site-config";
import { takeScreenshot as screenshotOne } from "./screenshotone";

export type Shot = { mime: string; data: Buffer };

const VIEWPORT = { width: 1280, height: 800 };

// ---------------- Built-in: Playwright + Chromium on this server ----------------

// Ad, tracking and chat scripts that slow pages down or cover the content.
const BLOCKED_HOSTS =
  /(doubleclick|googlesyndication|googletagmanager|google-analytics|adservice|adnxs|facebook\.net|hotjar|intercom|crisp\.chat|drift|hubspot|zdassets|tawk\.to|livechatinc|clarity\.ms|segment\.(io|com)|mixpanel|fullstory|onetrust|cookiebot|cookielaw|usercentrics|termly|quantcast|trustarc|osano|iubenda)/i;

// Hides common cookie banners, consent dialogs and chat widgets. We hide them; we never click "accept".
const HIDE_CSS = `
  #onetrust-consent-sdk, #onetrust-banner-sdk, #CybotCookiebotDialog, #usercentrics-root, .cc-window, .cc-banner,
  #cookie-banner, #cookie-notice, #cookie-law-info-bar, .cookie-banner, .cookie-consent, .cookie-notice, .cookies-banner,
  [id*="cookie" i][class*="banner" i], [class*="cookie-consent" i], [class*="CookieConsent" i], [aria-label*="cookie" i],
  #hubspot-messages-iframe-container, #intercom-container, .intercom-lightweight-app, #crisp-chatbox, #drift-widget,
  iframe[title*="chat" i], [id*="chat-widget" i], .grecaptcha-badge,
  ins.adsbygoogle, [id^="google_ads"], [id*="ad-slot" i], [class*="ad-slot" i], [data-testid*="ad-slot" i], [data-testid*="advert" i],
  [class*="advert" i]:not(body):not(html), [aria-label="advertisement" i], [class*="dotcom-ad" i], [id*="leaderboard-ad" i]
  { display: none !important; visibility: hidden !important; }
`;

const g = globalThis as unknown as { __aseoBrowser?: Promise<Browser> };

/** One shared headless Chromium per server process. Relaunches if it crashed. */
async function browser(): Promise<Browser> {
  if (g.__aseoBrowser) {
    const b = await g.__aseoBrowser.catch(() => null);
    if (b?.isConnected()) return b;
  }
  g.__aseoBrowser = (async () => {
    const { chromium } = await import("playwright");
    return chromium.launch({ headless: true, args: ["--disable-dev-shm-usage", "--no-sandbox"] });
  })();
  return g.__aseoBrowser;
}

// Screenshots at the same time per server. Each browser page uses memory.
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

export async function builtinScreenshot(url: string): Promise<Shot> {
  return slot(async () => {
    let b: Browser;
    try {
      b = await browser();
    } catch (e) {
      throw new Error(
        `The built-in screenshot browser could not start (${(e as Error).message.split("\n")[0]}). On the server, run "npx playwright install --with-deps chromium", or choose another screenshot service in Settings.`,
      );
    }
    const context = await b.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      locale: "en-US",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    });
    try {
      await context.route("**/*", (route) => {
        const req = route.request();
        if (BLOCKED_HOSTS.test(new URL(req.url()).hostname) || req.resourceType() === "media") return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      if (res && res.status() >= 400) throw new Error(`The page answered HTTP ${res.status()}.`);
      // Let fonts, images and client-side rendering settle, but never wait forever.
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
      await page.addStyleTag({ content: HIDE_CSS }).catch(() => {});
      await page.waitForTimeout(800);
      const data = await page.screenshot({ type: "jpeg", quality: 80, fullPage: false });
      return { mime: "image/jpeg", data };
    } catch (e) {
      throw new Error(`Screenshot of ${url} failed: ${(e as Error).message.split("\n")[0]}`);
    } finally {
      await context.close().catch(() => {});
    }
  });
}

/**
 * The hero picture a page shows at the top of its article: the first visual block (a background picture, an image, an SVG or
 * a canvas) that is 500 pixels wide or more, 200 to 700 tall, and starts within the first screen. Null when the page has none.
 * Cookie banners and chat widgets are hidden first, as for any screenshot.
 */
export async function pageHeroScreenshot(url: string): Promise<Shot | null> {
  return slot(async () => {
    let b: Browser;
    try {
      b = await browser();
    } catch {
      return null;
    }
    const context = await b.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: "en-US" });
    try {
      await context.route("**/*", (route) => {
        const req = route.request();
        if (BLOCKED_HOSTS.test(new URL(req.url()).hostname) || req.resourceType() === "media") return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      if (!res || res.status() >= 400) return null;
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
      await page.addStyleTag({ content: HIDE_CSS }).catch(() => {});
      await page.waitForTimeout(500);
      const found = await page.evaluate(() => {
        const root = document.querySelector("main") ?? document.querySelector("article") ?? document.body;
        for (const el of Array.from(root.querySelectorAll<HTMLElement>("*"))) {
          const r = el.getBoundingClientRect();
          if (r.width < 500 || r.height < 200 || r.height > 700 || r.top < 0 || r.top > window.innerHeight) continue;
          const cs = getComputedStyle(el);
          const visual = cs.backgroundImage !== "none" || el.querySelector("img, svg, canvas, picture") !== null;
          if (!visual) continue;
          el.setAttribute("data-aseo-hero", "1");
          return true;
        }
        return false;
      });
      if (!found) return null;
      const data = await page.locator("[data-aseo-hero]").first().screenshot({ type: "jpeg", quality: 85 });
      return { mime: "image/jpeg", data };
    } catch {
      return null;
    } finally {
      await context.close().catch(() => {});
    }
  });
}

// ---------------- Microlink ----------------

export async function microlinkScreenshot(url: string, apiKey?: string): Promise<Shot> {
  const params = new URLSearchParams({
    url,
    screenshot: "true",
    meta: "false",
    "viewport.width": String(VIEWPORT.width),
    "viewport.height": String(VIEWPORT.height),
  });
  const base = apiKey ? "https://pro.microlink.io" : "https://api.microlink.io";
  const res = await fetch(`${base}/?${params}`, {
    headers: apiKey ? { "x-api-key": apiKey } : {},
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: { screenshot?: { url?: string } } } | null;
  if (res.status === 429) throw new Error("Microlink free limit reached (about 50 a day). Add a Microlink API key or use the built-in service.");
  const imgUrl = json?.data?.screenshot?.url;
  if (!res.ok || json?.status !== "success" || !imgUrl) throw new Error(`Microlink error ${res.status}: ${json?.message ?? "no screenshot"}`);
  const img = await fetch(imgUrl, { signal: AbortSignal.timeout(30_000) });
  if (!img.ok) throw new Error(`Could not download the Microlink image (${img.status}).`);
  return { mime: img.headers.get("content-type") || "image/png", data: Buffer.from(await img.arrayBuffer()) };
}

// ---------------- Dispatch ----------------

export function screenshotProvider(config: SiteConfig): ScreenshotProvider {
  return config.screenshots.provider;
}

/** True when the site can take screenshots (so QA may require images). */
export function screenshotsAvailable(config: SiteConfig, secrets: SiteSecrets): boolean {
  if (config.screenshots.provider === "screenshotone") return Boolean(secrets.screenshotoneAccessKey);
  if (config.screenshots.provider === "none") return false;
  return true;
}

/** Refuses broken pages, so an article never shows a screenshot of a "404 Not found" page. */
async function assertPageLoads(url: string) {
  let status = 0;
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Mozilla/5.0 AgenticSEO" } });
    status = res.status;
  } catch (e) {
    throw new Error(`${url} did not answer (${(e as Error).message}). Use a real, public page.`);
  }
  if (status >= 400) throw new Error(`${url} answered HTTP ${status}. Use a page that exists.`);
}

export async function takeSiteScreenshot(config: SiteConfig, secrets: SiteSecrets, url: string): Promise<Shot> {
  // The built-in browser checks the status itself; the paid services would capture an error page.
  if (config.screenshots.provider === "screenshotone" || config.screenshots.provider === "microlink") await assertPageLoads(url);
  switch (config.screenshots.provider) {
    case "screenshotone":
      if (!secrets.screenshotoneAccessKey) throw new Error("No ScreenshotOne access key.");
      return screenshotOne(secrets.screenshotoneAccessKey, url);
    case "microlink":
      return microlinkScreenshot(url, secrets.microlinkApiKey);
    case "none":
      throw new Error("Screenshots are turned off for this site.");
    default:
      return builtinScreenshot(url);
  }
}
