import "server-only";
import { randomToken } from "@/lib/crypto";
import { emailProvider, sendMail, type MailMessage } from "@/lib/email";
import type { LifecycleMode } from "./config";

// A transport takes a finished message and returns the id the provider gave it (if any).
// Two of them: the log transport for development, and the provider transport for live sending.
export type MailTransport = {
  /** Stored on each send: "log", or the provider name. */
  name: string;
  send(mail: MailMessage): Promise<{ messageId?: string }>;
};

/** Development: prints the message to the server console. Nothing is sent. */
export const logTransport: MailTransport = {
  name: "log",
  async send(mail) {
    console.log(`[mail:log] to=${mail.to} subject="${mail.subject}"`);
    console.log(mail.text);
    return { messageId: `log-${randomToken(12)}` };
  },
};

/** Live: sends through the provider chosen by EMAIL_PROVIDER. */
export const providerTransport: MailTransport = {
  get name() {
    return emailProvider();
  },
  send: sendMail,
};

/** The transport for a mode. Null when sending is off. */
export function transportFor(mode: LifecycleMode): MailTransport | null {
  if (mode === "log") return logTransport;
  if (mode === "live") return providerTransport;
  return null;
}
