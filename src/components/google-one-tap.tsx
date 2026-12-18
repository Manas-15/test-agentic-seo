"use client";

import { useEffect } from "react";

// Google Identity Services (One Tap). Loaded once from Google; typed here for the parts we use.
type GoogleIdApi = {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
        context?: "signin" | "signup" | "use";
        itp_support?: boolean;
      }): void;
      prompt(): void;
      cancel(): void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdApi;
  }
}

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

function loadScript(): Promise<GoogleIdApi> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () =>
      window.google?.accounts?.id ? resolve(window.google) : reject(new Error("no GIS")),
    );
    script.addEventListener("error", () => reject(new Error("GIS load failed")));
  });
}

/**
 * "One tap" sign-in on the log in page: Google shows the person's account in a prompt
 * and signs them in without leaving the page. The ID token is checked on the server.
 */
export function GoogleOneTap({ clientId }: { clientId: string }) {
  useEffect(() => {
    // Google only accepts One Tap from the origins listed on the OAuth client. Skip it elsewhere so the
    // browser console stays clean. An unset list means no restriction.
    const allowed = (process.env.NEXT_PUBLIC_GOOGLE_ONE_TAP_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim().replace(/\/$/, ""))
      .filter(Boolean);
    if (allowed.length > 0 && !allowed.includes(window.location.origin)) return;

    let cancelled = false;
    loadScript()
      .then((gsi) => {
        if (cancelled) return;
        gsi.accounts.id.initialize({
          client_id: clientId,
          context: "signin",
          auto_select: false,
          cancel_on_tap_outside: false,
          itp_support: true,
          callback: async ({ credential }) => {
            const res = await fetch("/api/auth/google/one-tap", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ credential }),
            });
            const data = (await res.json()) as { path?: string; error?: string };
            if (!res.ok || !data.path) {
              // Show the reason on this page instead of failing silently.
              const url = new URL(window.location.href);
              url.searchParams.set("error", data.error ?? "Google sign-in did not finish. Try again.");
              window.location.assign(url.toString());
              return;
            }
            window.location.assign(data.path);
          },
        });
        gsi.accounts.id.prompt();
      })
      .catch(() => {
        // Google's script did not load (blocked or offline). The button still works.
      });
    return () => {
      cancelled = true;
      window.google?.accounts?.id.cancel();
    };
  }, [clientId]);
  return null;
}
