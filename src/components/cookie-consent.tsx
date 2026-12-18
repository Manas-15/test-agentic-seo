"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

// Google Tag Manager loads only after the visitor accepts. Declining (or not answering) loads nothing.
// The choice is stored in this browser's local storage, not in a cookie.
const GTM_ID = "GTM-PGRSTWBC";
const STORAGE_KEY = "aseo_consent";
/** Window event that reopens the banner, sent by the "Cookie settings" button in the footer. */
export const OPEN_COOKIE_SETTINGS = "aseo:open-cookie-settings";
const CHANGED = "aseo:consent-changed";

/** True for localhost, loopback, *.local and private-network addresses (10.x, 172.16-31.x, 192.168.x, 169.254.x, ::1). */
export function isLocalHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "::1") return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

// Evaluated on the client only; the server snapshot below keeps the first render identical to the server's.
const getIsLocal = () => isLocalHost(window.location.hostname);

type Choice = "accepted" | "declined" | null;

function readChoice(): Choice {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "accepted" || v === "declined" ? v : null;
  } catch {
    return null; // storage blocked: ask again next time
  }
}

function saveChoice(v: "accepted" | "declined") {
  try {
    window.localStorage.setItem(STORAGE_KEY, v);
  } catch {
    // Storage blocked: the choice lasts for this page view only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** The dataLayer and gtag function GTM expects, set up before the container loads. Runs only after an accept. */
function initDataLayer() {
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  const dataLayer = w.dataLayer;
  (window as unknown as { gtag: (...args: unknown[]) => void }).gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  (window as unknown as { gtag: (...args: unknown[]) => void }).gtag("js", new Date());
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Cookie banner. Renders Google Tag Manager only when the visitor has accepted. */
export function CookieConsent() {
  // "pending" until the browser has read the saved choice, so the server and first render agree.
  const choice = useSyncExternalStore<Choice | "pending">(subscribe, readChoice, () => "pending");
  // Never load tracking from a developer machine or a private network address.
  const local = useSyncExternalStore(() => () => {}, getIsLocal, () => false);
  // The admin area is never tracked either.
  const pathname = usePathname();
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  const untracked = local || admin;
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const reopen = () => setReopened(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
  }, []);

  const open = choice !== "pending" && (choice === null || reopened);

  useEffect(() => {
    if (choice === "accepted" && !untracked) initDataLayer();
  }, [choice, untracked]);

  // Client-side navigation into /admin: tags already running on this page cannot be unloaded, so reload without them.
  useEffect(() => {
    if (admin && (window as unknown as { dataLayer?: unknown[] }).dataLayer) window.location.reload();
  }, [admin]);

  function decide(v: "accepted" | "declined") {
    const had = choice;
    saveChoice(v);
    setReopened(false);
    // Tags that already ran on this page cannot be unloaded, so a decline after an accept reloads the page.
    if (v === "declined" && had === "accepted") window.location.reload();
  }

  return (
    <>
      {choice === "accepted" && !untracked && <Script id="gtm-loader" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} async />}
      {open && (
        <div
          role="dialog"
          aria-label="Cookie choices"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-lg border border-gray-200 bg-white p-4 shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4"
        >
          <p className="text-sm text-gray-700">
            We use Google Tag Manager to measure how the site is used. It loads only if you accept. The app itself needs only the cookies it cannot work without. See our{" "}
            <Link href="/legal/cookies" className="text-brand-700 underline">
              Cookie Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => decide("declined")}>
              Decline
            </Button>
            <Button type="button" size="sm" onClick={() => decide("accepted")}>
              Accept
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

/** Footer button that reopens the cookie choices. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? "hover:text-brand-700"} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}>
      Cookie settings
    </button>
  );
}
