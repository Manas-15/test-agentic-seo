// Where and on what a person signed up: device type, browser, system and place. Read once, when the account is created.
// Place comes from the hosting platform's headers (Vercel, Cloudflare, CloudFront). The IP address is never stored or sent anywhere.
// This file has no server-only import, so the parsers can be tested on their own.

export type SignupOrigin = {
  device: "mobile" | "tablet" | "desktop" | "";
  browser: string;
  os: string;
  country: string;
  region: string;
  city: string;
};

export const EMPTY_ORIGIN: SignupOrigin = { device: "", browser: "", os: "", country: "", region: "", city: "" };

type Headers = { get(name: string): string | null };

export function parseUserAgent(ua: string, clientHintMobile?: string | null): Pick<SignupOrigin, "device" | "browser" | "os"> {
  if (!ua) return { device: "", browser: "", os: "" };
  const os = /iPhone|iPad|iPod/i.test(ua) ? "iOS" : /Android/i.test(ua) ? "Android" : /Windows/i.test(ua) ? "Windows" : /Mac OS X|Macintosh/i.test(ua) ? "macOS" : /CrOS/i.test(ua) ? "ChromeOS" : /Linux/i.test(ua) ? "Linux" : "";
  // Order matters: Edge, Opera and Samsung Internet also say Chrome, and Chrome also says Safari.
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "";
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const mobile = /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua) || clientHintMobile === "?1";
  return { device: tablet ? "tablet" : mobile ? "mobile" : "desktop", browser, os };
}

const decode = (v: string | null) => {
  if (!v) return "";
  try {
    return decodeURIComponent(v).slice(0, 80);
  } catch {
    return v.slice(0, 80);
  }
};

/** Reads the request headers of the sign-up. Anything the platform does not send stays empty. */
export function originFromHeaders(h: Headers): SignupOrigin {
  const country = (h.get("x-vercel-ip-country") || h.get("cf-ipcountry") || h.get("cloudfront-viewer-country") || "").toUpperCase();
  return {
    ...parseUserAgent(h.get("user-agent") ?? "", h.get("sec-ch-ua-mobile")),
    country: /^[A-Z]{2}$/.test(country) ? country : "",
    region: decode(h.get("x-vercel-ip-country-region") || h.get("cloudfront-viewer-country-region")),
    city: decode(h.get("x-vercel-ip-city") || h.get("cf-ipcity") || h.get("cloudfront-viewer-city")),
  };
}

/** The visitor's IP address from the proxy headers. Used for one place lookup and never stored. */
export function clientIp(h: Headers): string {
  const raw = h.get("cf-connecting-ip") || h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0] || "";
  return raw.trim().replace(/^\[|\]$/g, "").replace(/^::ffff:/i, "");
}

/** True for addresses that no lookup service can place: loopback, home and office networks, link-local. */
export function isPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip.includes(":")) return /^(::1?$|f[cd]|fe80)/i.test(ip);
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

/** Reads a lookup answer (ipwho.is, ipapi.co and similar use these names). Returns empty fields when the lookup failed. */
export function parseGeo(data: unknown): Pick<SignupOrigin, "country" | "region" | "city"> {
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.success === false || d.error === true) return { country: "", region: "", city: "" };
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
  const country = text(d.country_code ?? d.countryCode).toUpperCase();
  return { country: /^[A-Z]{2}$/.test(country) ? country : "", region: text(d.region ?? d.regionName), city: text(d.city) };
}

const COUNTRY_NAMES = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

export function countryName(code: string): string {
  if (!code) return "";
  try {
    return COUNTRY_NAMES?.of(code) ?? code;
  } catch {
    return code;
  }
}

export const DEVICE_LABEL = { mobile: "Mobile", tablet: "Tablet", desktop: "Desktop / web" } as const;
