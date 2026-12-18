"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAuthCode, OAuthError, validateAuthorizeRequest } from "@/lib/oauth";
import { AUTHORIZE_FIELDS, authorizeQuery } from "./params";

/** The person clicked Allow or Deny. Every request field is checked again here, not trusted from the form. */
export async function decideAuthorizeAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const params = Object.fromEntries(AUTHORIZE_FIELDS.map((k) => [k, String(fd.get(k) ?? "") || undefined]));

  let target: string;
  try {
    const req = await validateAuthorizeRequest(params);
    const url = new URL(req.redirectUri);
    if (fd.get("decision") === "allow") {
      url.searchParams.set("code", await createAuthCode({ clientId: req.client.id, userId: user.id, redirectUri: req.redirectUri, codeChallenge: req.codeChallenge, scope: req.scope }));
    } else {
      url.searchParams.set("error", "access_denied");
      url.searchParams.set("error_description", "The person declined access.");
    }
    if (req.state) url.searchParams.set("state", req.state);
    target = url.toString();
  } catch (err) {
    // Not safe to send back to the client: show the error page again instead.
    if (!(err instanceof OAuthError)) throw err;
    target = `/oauth/authorize?${authorizeQuery(params)}`;
  }
  redirect(target);
}
