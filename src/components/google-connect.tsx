import { buttonClass } from "@/components/ui";

export function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="mr-1.5 inline-block h-4 w-4 align-[-3px]">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7-10.1 7-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.1.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Starts "Connect with Google" for a site. `back` is the settings page to return to. */
export function GoogleConnectLink({ siteId, back = "integrations", connected }: { siteId: string; back?: "integrations" | "analytics"; connected: boolean }) {
  return (
    <a href={`/api/integrations/google/start?siteId=${siteId}&back=${back}`} className={buttonClass("secondary", "sm") + " inline-flex items-center"}>
      <GoogleLogo />
      {connected ? "Reconnect with Google" : "Connect with Google"}
    </a>
  );
}
