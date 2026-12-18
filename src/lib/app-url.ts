// Redirects must use the public address (APP_URL). Behind the reverse proxy, req.url is the
// container's internal address (https://localhost:3000), so it cannot be used to build redirects.
export function appRedirectUrl(path: string): URL {
  return new URL(path, process.env.APP_URL || "http://localhost:3000");
}
