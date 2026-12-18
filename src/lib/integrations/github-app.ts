import "server-only";
import { createSign } from "node:crypto";
import { appUrl } from "@/lib/publishers/render";

// "Connect with GitHub" for one site, through a GitHub App the operator registers once.
// The owner installs the app on their account or organisation and picks the repositories.
// The site keeps the installation id; short-lived installation tokens are made on demand.
// Needs GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY (PEM) and GITHUB_APP_SLUG (the app's URL name).

export const GITHUB_APP_STATE_COOKIE = "aseo_github_app";

export function githubAppConfigured() {
  return Boolean(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_PRIVATE_KEY && process.env.GITHUB_APP_SLUG);
}

export function githubAppInstallUrl(state: string) {
  const params = new URLSearchParams({ state });
  return `https://github.com/apps/${process.env.GITHUB_APP_SLUG}/installations/new?${params}`;
}

/** Signs the JWT that identifies the app itself (valid 9 minutes). */
function appJwt(): string {
  const b64 = (v: object | string) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iat: now - 60, exp: now + 540, iss: process.env.GITHUB_APP_ID })}`;
  const key = (process.env.GITHUB_APP_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  const sig = createSign("RSA-SHA256").update(unsigned).sign(key, "base64url");
  return `${unsigned}.${sig}`;
}

async function githubApi<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    method: path.includes("/access_tokens") ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "agenticseo" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return (await res.json()) as T;
}

/** Checks that an installation exists for this app and returns the account it was installed on. */
export async function githubInstallation(installationId: string): Promise<{ id: string; login: string; accountType: string }> {
  const info = await githubApi<{ id: number; account: { login: string; type: string } }>(`/app/installations/${encodeURIComponent(installationId)}`, appJwt());
  return { id: String(info.id), login: info.account.login, accountType: info.account.type };
}

/** A short-lived token for one installation, for reading its repositories. */
export async function githubInstallationToken(installationId: string): Promise<string> {
  const res = await githubApi<{ token: string }>(`/app/installations/${encodeURIComponent(installationId)}/access_tokens`, appJwt());
  return res.token;
}

/** The repositories the owner picked for this installation (full names, e.g. acme/site). */
export async function githubInstallationRepos(installationId: string): Promise<{ total: number; names: string[] }> {
  const token = await githubInstallationToken(installationId);
  const res = await githubApi<{ total_count: number; repositories: { full_name: string }[] }>("/installation/repositories?per_page=100", token);
  return { total: res.total_count, names: res.repositories.map((r) => r.full_name) };
}

export function githubAppRedirectUri() {
  return `${appUrl()}/api/integrations/github/callback`;
}

/** GitHub REST call with a JSON body (for writes). Errors carry GitHub's own message. */
async function githubWrite<T>(method: "POST" | "PUT", path: string, token: string, body: object): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "agenticseo", "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${json.message ?? path}`);
  return json;
}

async function githubGet<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "agenticseo" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return (await res.json()) as T;
}

const repoPath = (repo: string) => repo.split("/").map(encodeURIComponent).join("/");
const filePathPart = (p: string) => p.split("/").map(encodeURIComponent).join("/");

type TreeEntry = { path: string; type: string };

/**
 * Finds the folder that holds the site's posts: the folder under content/ (or src/content/) with the most .md files.
 * Ties go to a folder named posts or blog. Returns the files in that folder, so the caller can match slugs.
 */
export async function findPostFolder(
  installationId: string,
  repo: string,
): Promise<{ branch: string; dir: string | null; files: string[]; all: string[] }> {
  const token = await githubInstallationToken(installationId);
  const meta = await githubGet<{ default_branch: string }>(`/repos/${repoPath(repo)}`, token);
  const tree = await githubGet<{ tree: TreeEntry[] }>(`/repos/${repoPath(repo)}/git/trees/${encodeURIComponent(meta.default_branch)}?recursive=1`, token);
  const all: string[] = [];
  const byDir = new Map<string, string[]>();
  for (const e of tree.tree) {
    if (e.type !== "blob" || !e.path.endsWith(".md") || !/^(src\/)?content\//.test(e.path)) continue;
    all.push(e.path);
    const dir = e.path.slice(0, e.path.lastIndexOf("/"));
    byDir.set(dir, [...(byDir.get(dir) ?? []), e.path]);
  }
  let best: string | null = null;
  for (const [dir, files] of byDir) {
    const bestCount = best ? (byDir.get(best)?.length ?? 0) : -1;
    const namedLikePosts = /\/(posts|blog)$/.test(dir);
    if (files.length > bestCount || (files.length === bestCount && namedLikePosts)) best = dir;
  }
  return { branch: meta.default_branch, dir: best, files: best ? (byDir.get(best) ?? []) : [], all };
}

/** Reads one file from a branch. Returns null when the file does not exist. */
export async function readRepoFile(installationId: string, repo: string, path: string, branch: string): Promise<{ text: string; sha: string } | null> {
  const token = await githubInstallationToken(installationId);
  const res = await fetch(`https://api.github.com/repos/${repoPath(repo)}/contents/${filePathPart(path)}?ref=${encodeURIComponent(branch)}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "agenticseo" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} reading ${path}`);
  const json = (await res.json()) as { content: string; sha: string };
  return { text: Buffer.from(json.content, "base64").toString("utf8"), sha: json.sha };
}

/**
 * Opens a pull request that adds a new file, or replaces an existing one when `sha` is given (the file's current blob
 * sha). Nothing on the default branch changes until the PR is merged.
 */
export async function openFilePullRequest(args: {
  installationId: string;
  repo: string;
  /** Files to add or replace. `base64` is the file's bytes; `sha` is set when replacing an existing file. */
  files: { path: string; base64: string; sha?: string }[];
  branch: string;
  title: string;
  body: string;
}): Promise<string> {
  const token = await githubInstallationToken(args.installationId);
  const repo = repoPath(args.repo);
  const meta = await githubGet<{ default_branch: string }>(`/repos/${repo}`, token);
  const base = await githubGet<{ object: { sha: string } }>(`/repos/${repo}/git/ref/heads/${encodeURIComponent(meta.default_branch)}`, token);
  await githubWrite("POST", `/repos/${repo}/git/refs`, token, { ref: `refs/heads/${args.branch}`, sha: base.object.sha });
  // The contents API writes one file per call, so each file is one commit on the new branch.
  for (const f of args.files) {
    await githubWrite("PUT", `/repos/${repo}/contents/${filePathPart(f.path)}`, token, {
      message: `${args.title} (${f.path})`,
      content: f.base64,
      branch: args.branch,
      ...(f.sha ? { sha: f.sha } : {}),
    });
  }
  const pr = await githubWrite<{ html_url: string }>("POST", `/repos/${repo}/pulls`, token, {
    title: args.title,
    head: args.branch,
    base: meta.default_branch,
    body: args.body,
  });
  return pr.html_url;
}

/**
 * Adds one commit per file to an existing branch (for a second click on the same page). Each file's current blob sha
 * is read from that branch, so a file changed by someone else since the last commit is not overwritten silently.
 */
export async function commitFilesToBranch(args: {
  installationId: string;
  repo: string;
  branch: string;
  files: { path: string; base64: string; message: string }[];
}): Promise<void> {
  for (const f of args.files) {
    const current = await readRepoFile(args.installationId, args.repo, f.path, args.branch);
    const token = await githubInstallationToken(args.installationId);
    await githubWrite("PUT", `/repos/${repoPath(args.repo)}/contents/${filePathPart(f.path)}`, token, {
      message: f.message,
      content: f.base64,
      branch: args.branch,
      ...(current ? { sha: current.sha } : {}),
    });
  }
}

/** The state of one pull request on GitHub: open, merged, or closed without a merge. */
export async function pullRequestStatus(installationId: string, repo: string, number: number): Promise<"open" | "merged" | "closed"> {
  const token = await githubInstallationToken(installationId);
  const pr = await githubGet<{ state: "open" | "closed"; merged_at: string | null }>(`/repos/${repoPath(repo)}/pulls/${number}`, token);
  if (pr.state === "open") return "open";
  return pr.merged_at ? "merged" : "closed";
}

/** The number of a pull request from its address, e.g. https://github.com/acme/site/pull/7 gives 7. */
export function pullRequestNumber(url: string): number | null {
  const m = url.match(/\/pull\/(\d+)(?:\D|$)/);
  return m ? Number(m[1]) : null;
}
