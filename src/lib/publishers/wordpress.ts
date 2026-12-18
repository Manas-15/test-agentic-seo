// WordPress REST API publisher. Signs in with an Application Password (WordPress 5.6 and later, Users > Profile).
// No server-only import, so it can be tested against a fake WordPress.
import { articleHtml, assetIdsIn, faqJsonLd, slugFromUrl } from "./content";

/**
 * How we sign in. "app" (default): an Application Password sent in the Authorization header.
 * "login": the user's login password, used like a browser does (session cookie and nonce). It needs no Authorization header,
 * for servers that strip it. `appPassword` holds whichever password the mode uses.
 */
export type WpCreds = { url: string; user: string; appPassword: string; mode?: "app" | "login" };

/** An error with words for the person. `status` is the HTTP status when there was one. */
export class WpError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
    this.name = "WpError";
  }
}

const TIMEOUT_MS = 30_000;

/** Origin of the WordPress site, from what the person typed. A subfolder install (example.com/blog) is kept. */
export function wpBase(input: string): string {
  const raw = input.trim().replace(/\/+$/, "");
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  return `${url.origin}${url.pathname.replace(/\/(wp-admin|wp-json)(\/.*)?$/, "").replace(/\/+$/, "")}`;
}

const LOCAL = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?$|.*\.local$|172\.(1[6-9]|2\d|3[01])\.)/i;

/** In production only public addresses are allowed, so a site's WordPress address cannot be used to reach servers on our own network. */
export function assertPublicAddress(base: string, production: boolean) {
  const host = new URL(base).hostname;
  if (production && LOCAL.test(host)) throw new WpError("That address is on a private network. Enter the public address of your WordPress site.");
}

function authHeader(c: WpCreds) {
  // WordPress shows application passwords in groups with spaces. The spaces are not part of the password.
  return `Basic ${Buffer.from(`${c.user}:${c.appPassword.replace(/\s+/g, "")}`).toString("base64")}`;
}

type Session = { cookie: string; nonce: string; at: number };
const sessions = new Map<string, Session>();
const SESSION_MS = 10 * 60_000;

/** Signs in with the login password, like a browser: the cookie from wp-login.php, then a REST nonce. Kept for a few minutes. */
async function loginSession(c: WpCreds, fresh: boolean): Promise<Session> {
  const base = wpBase(c.url);
  const key = `${base}|${c.user}|${Buffer.from(c.appPassword).toString("base64")}`;
  const cached = sessions.get(key);
  if (!fresh && cached && Date.now() - cached.at < SESSION_MS) return cached;
  sessions.delete(key);
  const opts = { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" as const };
  try {
    const res = await fetch(`${base}/wp-login.php`, {
      ...opts,
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: "wordpress_test_cookie=WP%20Cookie%20check", accept: "text/html" },
      body: new URLSearchParams({ log: c.user, pwd: c.appPassword, "wp-submit": "Log In", redirect_to: `${base}/wp-admin/`, testcookie: "1", rememberme: "forever" }).toString(),
    });
    const jar = res.headers.getSetCookie().map((h) => h.split(";")[0]).filter((h) => h.includes("="));
    if (!jar.some((h) => h.startsWith("wordpress_logged_in"))) {
      const html = res.status === 200 ? await res.text() : "";
      if (/id="login_error"|incorrect|not registered|invalid/i.test(html) && !/otp|two.?factor|captcha|authenticator|verification code/i.test(html)) throw new WpError("WordPress did not accept the username or login password.");
      if (res.status >= 300 && res.status < 400) throw new WpError("WordPress asked for an extra step when signing in (two-factor login, a captcha or a login-protection plugin). Signing in with the login password cannot work here. Use an Application Password instead.");
      if (res.status === 403 || res.status === 429) throw new WpError("The site blocked the sign-in (a firewall or login-protection plugin). Use an Application Password instead, or ask the site's owner to allow our server.");
      throw new WpError("We could not sign in to WordPress with the login password. The sign-in page may be protected by a captcha or extra step. Use an Application Password instead.");
    }
    const cookie = jar.join("; ");
    const nonceRes = await fetch(`${base}/wp-admin/admin-ajax.php?action=rest-nonce`, { ...opts, headers: { cookie } });
    const nonce = (await nonceRes.text()).trim();
    if (!nonceRes.ok || !/^[a-zA-Z0-9]{6,20}$/.test(nonce)) throw new WpError("We signed in, but WordPress would not give us permission to use its API. Check that the user is an Editor or Administrator and that no plugin blocks the REST API.");
    const session = { cookie, nonce, at: Date.now() };
    sessions.set(key, session);
    return session;
  } catch (e) {
    if (e instanceof WpError) throw e;
    const err = e as Error & { cause?: { code?: string } };
    if (err.name === "TimeoutError") throw new WpError("WordPress took too long to answer. Try again.");
    throw new WpError(`We could not reach your WordPress site (${err.cause?.code || err.message}).`);
  }
}

type Init = { method?: string; json?: unknown; body?: Uint8Array; headers?: Record<string, string>; retry?: boolean };

function explain(status: number, code: string, message: string, path: string, mode?: "app" | "login"): string {
  // WordPress never saw the sign-in at all: a wrong password would say incorrect_password or invalid_username instead.
  // The web server, a proxy (Cloudflare) or a security plugin removed the Authorization header before WordPress ran.
  if (mode === "login" && (status === 401 || code === "rest_cookie_invalid_nonce")) return "WordPress did not accept the login session. Check the username and login password, and that no plugin blocks the REST API for logged-in users.";
  if (status === 401 && code === "rest_not_logged_in") {
    return "WordPress did not receive the sign-in. The username and password may be fine: the web server or a security plugin is removing the Authorization header. On Apache or LiteSpeed add these two lines to .htaccess above the WordPress block: RewriteEngine On, then RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]. On Nginx add fastcgi_param HTTP_AUTHORIZATION $http_authorization; to the PHP block. Also check Cloudflare and security plugins. Or choose the Login password sign-in method in the settings, which does not need that header. Then test again.";
  }
  if (status === 401 || code === "incorrect_password" || code === "invalid_username") return "WordPress did not accept the username or application password. Create a new application password and check the username.";
  if (status === 403) return `WordPress says this user is not allowed to do that (${message || code}). Use a user with the Editor or Administrator role.`;
  if (status === 404 && /^\/wp-json\/?$|rest_no_route/.test(code || path)) return "The WordPress REST API was not found at this address. Check the address, and that no plugin turns the REST API off.";
  if (status === 404) return "WordPress could not find that. Check the site address.";
  if (status === 429) return "WordPress is limiting requests. Wait a minute and try again.";
  if (status >= 500) return `WordPress had an error (${status}). ${message || "Try again in a moment."}`;
  return `WordPress said: ${message || code || status}`;
}

/** The first complete JSON object or array in a text, ignoring anything printed before or after it. Null when there is none. */
function firstJson(text: string): unknown {
  const start = text.search(/[{[]/);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") {
      if (--depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** One call to the REST API. Reads are retried a few times on rate limits and server errors. Writes are never retried, so a post is never created twice. */
async function wp<T>(c: WpCreds, path: string, init: Init = {}): Promise<T> {
  const url = `${wpBase(c.url)}${path}`;
  const attempts = init.retry === false || (init.method && init.method !== "GET") ? 1 : 3;
  let relogin = false;
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    const auth: Record<string, string> = c.mode === "login" ? await loginSession(c, relogin).then((x) => ({ cookie: x.cookie, "x-wp-nonce": x.nonce })) : { authorization: authHeader(c) };
    try {
      res = await fetch(url, {
        method: init.method ?? "GET",
        headers: { ...auth, accept: "application/json", ...(init.json !== undefined ? { "content-type": "application/json" } : {}), ...init.headers },
        body: init.json !== undefined ? JSON.stringify(init.json) : init.body ? Buffer.from(init.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: "follow",
      });
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      if (attempt < attempts) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
        continue;
      }
      if (err.name === "TimeoutError") throw new WpError("WordPress took too long to answer. Try again.");
      const code = err.cause?.code ?? "";
      if (/CERT|SSL|TLS/i.test(code)) throw new WpError("The site's security certificate (HTTPS) is not valid, so we cannot connect safely.");
      if (/ENOTFOUND|EAI_AGAIN/.test(code)) throw new WpError("We could not find that address. Check the spelling of your WordPress address.");
      throw new WpError(`We could not reach your WordPress site (${code || err.message}).`);
    }
    if ((res.status === 429 || res.status >= 502) && attempt < attempts) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      continue;
    }
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // PHP notices or warnings printed before or after the JSON (WP_DEBUG, a plugin): read the first complete JSON value.
      data = firstJson(text);
    }
    if (!res.ok) {
      const d = (data ?? {}) as { code?: string; message?: string };
      // An old nonce: nothing was done, so sign in again and repeat the call once.
      if (c.mode === "login" && !relogin && res.status === 403 && d.code === "rest_cookie_invalid_nonce") {
        relogin = true;
        attempt--;
        continue;
      }
      throw new WpError(explain(res.status, d.code ?? "", (d.message ?? "").replace(/<[^>]+>/g, ""), path, c.mode), res.status);
    }
    if (data === null && text) {
      // The call worked (2xx) but the reply is not clean JSON. For a write, nothing may be repeated, so pick the post's id and address out of the text.
      const id = /"id"\s*:\s*(\d+)/.exec(text)?.[1];
      if (id) {
        const unescape = (v: string) => v.replace(/\\\//g, "/");
        const link = /"link"\s*:\s*"([^"]+)"/.exec(text)?.[1] ?? /"guid"\s*:\s*\{\s*"rendered"\s*:\s*"([^"]+)"/.exec(text)?.[1];
        const status = /"status"\s*:\s*"([a-z_]+)"/.exec(text)?.[1];
        const src = /"source_url"\s*:\s*"([^"]+)"/.exec(text)?.[1];
        console.warn(`[wordpress] ${init.method ?? "GET"} ${path} answered ${res.status} with a reply that is not clean JSON (${text.length} characters). Read the id from it. Tail: ${JSON.stringify(text.slice(-200))}`);
        return { id: Number(id), link: unescape(link ?? `${wpBase(c.url)}/?p=${id}`), status: status ?? "draft", source_url: src ? unescape(src) : "" } as T;
      }
      const seen = text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
      throw new WpError(`The address answered, but not like WordPress (${init.method ?? "GET"} ${path} gave status ${res.status}: "${seen}"). Check that it is the address of your WordPress site. If your public website is built separately (a headless site), use the address where you log in to WordPress, often api.yoursite.com or cms.yoursite.com.`);
    }
    return data as T;
  }
}

export type WpTestResult = { name: string; canPublish: boolean; canUploadHtmlScripts: boolean; message: string };

/** Checks the address, the user and the application password, and what the user may do. */
export async function wpTest(c: WpCreds): Promise<WpTestResult> {
  const me = await wp<{ name?: string; capabilities?: Record<string, boolean>; roles?: string[] }>(c, "/wp-json/wp/v2/users/me?context=edit");
  const caps = me.capabilities ?? {};
  const canPublish = Boolean(caps.publish_posts);
  const canEdit = Boolean(caps.edit_posts);
  if (!canEdit) throw new WpError("This user cannot create posts. Use a user with the Author, Editor or Administrator role.");
  const base = wpBase(c.url);
  const https = base.startsWith("https://") ? "" : " Note: the address is not HTTPS. WordPress usually refuses application passwords over plain HTTP.";
  return {
    name: me.name ?? c.user,
    canPublish,
    canUploadHtmlScripts: Boolean(caps.unfiltered_html),
    message: `${c.mode === "login" ? "Signed in with the login password. " : ""}Connected as ${me.name ?? c.user}. ${canPublish ? "This user can publish posts." : "This user can save drafts but cannot publish. Use an Editor or Administrator to publish."}${https}`,
  };
}

export type WpAsset = { mime: string; data: Uint8Array; alt: string };

export type WpPublishInput = {
  article: { title: string; slug: string; excerpt: string; metaDescription: string; bodyMarkdown: string; faq: { question: string; answer: string }[]; coverAssetId: string | null };
  mode: "draft" | "publish";
  /** The page this article replaces (a refresh). When set, that post is updated and keeps its address. */
  existingUrl: string | null;
  loadAsset: (id: string) => Promise<WpAsset | null>;
};

export type WpPublishResult = { remoteId: string; url: string; editUrl: string; status: "draft" | "published"; action: "created" | "updated"; notes: string[] };

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

async function uploadImage(c: WpCreds, id: string, filename: string, asset: WpAsset): Promise<{ id: number; url: string }> {
  const ext = EXT[asset.mime] ?? "jpg";
  const media = await wp<{ id: number; source_url: string }>(c, "/wp-json/wp/v2/media", {
    method: "POST",
    body: asset.data,
    headers: { "content-type": asset.mime, "content-disposition": `attachment; filename="${filename}.${ext}"` },
  });
  if (asset.alt) await wp(c, `/wp-json/wp/v2/media/${media.id}`, { method: "POST", json: { alt_text: asset.alt.slice(0, 300) } }).catch(() => undefined);
  return { id: media.id, url: media.source_url };
}

type WpPost = { id: number; link: string; status: string; slug: string };

/** Finds the post or page that lives at a public address, by its slug. Null when WordPress has none (for example with ?p=123 addresses). */
async function findByUrl(c: WpCreds, url: string): Promise<{ post: WpPost; kind: "posts" | "pages" } | null> {
  const slug = slugFromUrl(url);
  if (!slug) return null;
  for (const kind of ["posts", "pages"] as const) {
    const found = await wp<WpPost[]>(c, `/wp-json/wp/v2/${kind}?slug=${encodeURIComponent(slug)}&status=any&context=edit&_fields=id,link,status,slug`);
    if (found.length) return { post: found[0], kind };
  }
  return null;
}

/** Sends an article to WordPress: uploads its images, then creates a post (draft or live) or updates the existing one. */
export async function wpPublish(c: WpCreds, input: WpPublishInput): Promise<WpPublishResult> {
  const notes: string[] = [];
  const me = await wpTest(c);
  if (input.mode === "publish" && !me.canPublish) throw new WpError("This WordPress user can save drafts but cannot publish. Use an Editor or Administrator, or save as a draft and publish it in WordPress.");

  // Update an existing page: find it first, so nothing is uploaded when it cannot be found.
  let existing: Awaited<ReturnType<typeof findByUrl>> = null;
  if (input.existingUrl) {
    existing = await findByUrl(c, input.existingUrl);
    if (!existing) throw new WpError(`We could not find the page ${input.existingUrl} in WordPress (its address may not use a slug). Open the ticket, clear the "Page to improve" address to publish it as a new post, or publish by hand.`);
    if (input.mode === "draft" && existing.post.status === "publish") {
      throw new WpError("This page is live. WordPress cannot keep a separate draft of a live post through the API. Use Review and publish to update it, or download the article and edit the post in WordPress.");
    }
  }

  // Images: upload each one the article uses, and point the text at the uploaded copy.
  const ids = assetIdsIn(input.article.bodyMarkdown);
  if (input.article.coverAssetId && !ids.includes(input.article.coverAssetId)) ids.push(input.article.coverAssetId);
  const uploaded = new Map<string, { id: number; url: string }>();
  for (const [i, id] of ids.entries()) {
    const asset = await input.loadAsset(id);
    if (!asset) {
      notes.push(`An image of the article was not found and was left out.`);
      continue;
    }
    uploaded.set(id, await uploadImage(c, id, `${input.article.slug || "article"}-${i + 1}`, asset));
  }
  if (uploaded.size) notes.push(`${uploaded.size} image${uploaded.size === 1 ? "" : "s"} uploaded to the WordPress media library.`);

  let content = articleHtml(input.article.bodyMarkdown, input.article.title, new Map([...uploaded].map(([id, u]) => [id, u.url])));
  const schema = faqJsonLd(input.article.faq);
  if (schema) {
    if (me.canUploadHtmlScripts) content += `\n${schema}`;
    else notes.push("The FAQ structured data was not added, because this WordPress user cannot add scripts. An SEO plugin can add it.");
  }
  const body: Record<string, unknown> = { title: input.article.title, content, excerpt: input.article.metaDescription || input.article.excerpt };

  if (existing) {
    // The address stays as it is, so the page keeps its rankings.
    const status = existing.post.status === "publish" ? "publish" : input.mode === "publish" ? "publish" : "draft";
    const post = await wp<WpPost>(c, `/wp-json/wp/v2/${existing.kind}/${existing.post.id}`, { method: "POST", json: { ...body, status } });
    notes.push("The existing page was updated and keeps its address.");
    return { remoteId: String(post.id), url: post.link, editUrl: `${wpBase(c.url)}/wp-admin/post.php?post=${post.id}&action=edit`, status: post.status === "publish" ? "published" : "draft", action: "updated", notes };
  }

  const cover = input.article.coverAssetId ? uploaded.get(input.article.coverAssetId) : undefined;
  const post = await wp<WpPost>(c, "/wp-json/wp/v2/posts", {
    method: "POST",
    json: { ...body, slug: input.article.slug, status: input.mode === "publish" ? "publish" : "draft", ...(cover ? { featured_media: cover.id } : {}) },
  });
  return { remoteId: String(post.id), url: post.link, editUrl: `${wpBase(c.url)}/wp-admin/post.php?post=${post.id}&action=edit`, status: post.status === "publish" ? "published" : "draft", action: "created", notes };
}
