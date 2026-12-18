import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SiteSecrets } from "./site-config";

let cachedKey: Buffer | null = null;

function key(): Buffer {
  if (cachedKey) return cachedKey;
  let secret = process.env.APP_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET must be set in production");
    // Development fallback: create one stable secret on disk.
    const file = path.join(process.cwd(), ".data", "app-secret");
    if (fs.existsSync(file)) secret = fs.readFileSync(file, "utf8").trim();
    else {
      secret = crypto.randomBytes(32).toString("hex");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, secret);
    }
  }
  cachedKey = crypto.createHash("sha256").update(secret).digest();
  return cachedKey;
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(".");
}

export function decrypt(payload: string): string {
  const [v, iv, tag, data] = payload.split(".");
  if (v !== "v1") throw new Error("Unknown secret format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

export function decryptSecrets(payload: string): SiteSecrets {
  if (!payload) return {};
  try {
    return JSON.parse(decrypt(payload)) as SiteSecrets;
  } catch {
    return {};
  }
}

export function encryptSecrets(secrets: SiteSecrets): string {
  return encrypt(JSON.stringify(secrets));
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

/** A short keyed signature over the given parts, made with APP_SECRET. Used for links we generate ourselves. */
export function signParts(...parts: string[]): string {
  return crypto.createHmac("sha256", key()).update(parts.join("\n")).digest("base64url").slice(0, 32);
}
