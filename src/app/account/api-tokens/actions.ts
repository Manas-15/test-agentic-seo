"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createApiToken, revokeApiToken, type TokenScope } from "@/lib/api-tokens";
import { requireUser } from "@/lib/auth";
import { disconnectClient } from "@/lib/oauth";

export type TokenState = { ok?: boolean; message?: string; token?: string; name?: string } | null;

const nameSchema = z.string().trim().min(1, "Give the token a name, for example 'Claude Code on my laptop'.").max(80, "Keep the name under 80 characters.");

/** Creates a token. The raw token comes back in this result only; it is not shown again after the page is left. */
export async function createApiTokenAction(_: TokenState, fd: FormData): Promise<TokenState> {
  const user = await requireUser();
  const parsed = nameSchema.safeParse(String(fd.get("name") ?? ""));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const scope: TokenScope = fd.get("scope") === "write" ? "write" : "read";
  try {
    const { token } = await createApiToken(user.id, parsed.data, scope);
    revalidatePath("/account/api-tokens");
    return { ok: true, token, name: parsed.data, message: `${scope === "write" ? "Read and write" : "Read only"} token created. Copy it now: it is not shown again.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Could not create the token." };
  }
}

/** Revokes one of the signed-in user's tokens. Clients using it stop working at once. */
export async function revokeApiTokenAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(fd.get("id") ?? "");
  if (id) await revokeApiToken(user.id, id);
  revalidatePath("/account/api-tokens");
}

/** Disconnects an app that signed in with OAuth. Its tokens stop working at once. */
export async function disconnectOAuthAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const clientId = String(fd.get("clientId") ?? "");
  if (clientId) await disconnectClient(user.id, clientId);
  revalidatePath("/account/api-tokens");
}
