import "server-only";
import { headers } from "next/headers";
import { EMPTY_ORIGIN, clientIp, isPrivateIp, originFromHeaders, parseGeo, type SignupOrigin } from "./signup-origin";

export type SignupMethod = "password" | "email_code" | "google";

/**
 * Looks up the place of an IP address. The hosting platform's headers are tried first (no lookup needed).
 * Otherwise one request goes to a free lookup service (ipwho.is by default, or GEOIP_URL with {ip} in it; set GEOIP_URL=off to turn it off).
 * The address is sent for this one lookup and is never saved. On a private address (local development) the lookup uses the
 * server's own public address, so a test sign-up shows where the developer is.
 */
async function lookupPlace(ip: string): Promise<Pick<SignupOrigin, "country" | "region" | "city">> {
  const template = process.env.GEOIP_URL ?? "https://ipwho.is/{ip}";
  if (template === "off") return { country: "", region: "", city: "" };
  const priv = isPrivateIp(ip);
  if (priv && process.env.NODE_ENV === "production") return { country: "", region: "", city: "" };
  try {
    const res = await fetch(template.replace("{ip}", priv ? "" : encodeURIComponent(ip)), { signal: AbortSignal.timeout(2500), headers: { accept: "application/json" } });
    return res.ok ? parseGeo(await res.json()) : { country: "", region: "", city: "" };
  } catch {
    return { country: "", region: "", city: "" };
  }
}

/** The columns to save on a new account: where and on what device the person signed up. Never throws, and never waits long. */
export async function signupColumns(method: SignupMethod) {
  let o = EMPTY_ORIGIN;
  try {
    const h = await headers();
    o = originFromHeaders(h);
    if (!o.country) o = { ...o, ...(await lookupPlace(clientIp(h))) };
  } catch {
    /* no request, for example in a script */
  }
  return { signupMethod: method, signupDevice: o.device, signupBrowser: o.browser, signupOs: o.os, signupCountry: o.country, signupRegion: o.region, signupCity: o.city };
}
