// Validates a Google service account key file. Shared by the browser (upload preview) and the server.

export type KeyCheck = { ok: true; json: string; email: string; projectId: string } | { ok: false; error: string };

export function checkServiceAccountKey(raw: string): KeyCheck {
  const text = raw.trim().replace(/^﻿/, "");
  if (!text) return { ok: false, error: "The key is empty." };
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    // Keys copied from a viewer sometimes have real line breaks inside private_key. Repair them.
    try {
      data = JSON.parse(text.replace(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----\s*/g, (k) => k.replace(/\r?\n/g, "\\n")));
    } catch (e) {
      return { ok: false, error: `This is not valid JSON (${(e as Error).message}). Upload the .json file you downloaded from Google Cloud.` };
    }
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, error: "The key must be a JSON object." };
  if ("installed" in data || "web" in data) {
    return {
      ok: false,
      error:
        "This is an OAuth client file, not a service account key. In Google Cloud go to IAM & Admin > Service Accounts > your account > Keys > Add key > JSON.",
    };
  }
  if (data.type !== "service_account") {
    return { ok: false, error: `The "type" must be "service_account" (this file has "${String(data.type ?? "no type")}").` };
  }
  const missing = ["client_email", "private_key"].filter((k) => typeof data[k] !== "string" || !data[k]);
  if (missing.length) return { ok: false, error: `The key is missing: ${missing.join(", ")}. Download a new JSON key.` };
  let privateKey = data.private_key as string;
  if (!privateKey.includes("\n") && privateKey.includes("\\n")) privateKey = privateKey.replace(/\\n/g, "\n");
  if (!privateKey.includes("BEGIN PRIVATE KEY")) return { ok: false, error: "The private_key value is not a private key." };
  const clean = { ...data, private_key: privateKey };
  return { ok: true, json: JSON.stringify(clean), email: data.client_email as string, projectId: String(data.project_id ?? "") };
}
