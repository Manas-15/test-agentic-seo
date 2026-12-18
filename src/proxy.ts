import { NextResponse, type NextRequest } from "next/server";
import { MARKETING_URL, SITE_URL } from "@/lib/company";

// Two hosts: the public site lives on MARKETING_URL (www), the signed-in app on SITE_URL (app).
// Public pages that a visitor reaches on the app host are moved to the marketing host, so there is one copy for search engines.
const APP_HOST = new URL(SITE_URL).host;
const MARKETING_HOST = new URL(MARKETING_URL).host;

const PUBLIC_PAGE = /^\/(pricing|about|alternatives|blog|changelog|docs|journey|legal|support|tools|newsletter)(\/|$)/;
const PUBLIC_FILE = /^\/(llms(-full)?\.txt|skill\.md|onboard\.md)$/;

function isPublicPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/index.md" || PUBLIC_PAGE.test(pathname) || PUBLIC_FILE.test(pathname);
}

// Public docs and blog pages can be read as markdown: append .md to the URL, or send Accept: text/markdown.
const AGENT_PAGE = /^\/(docs|blog)(\/|$)/;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Signed-in users keep the homepage on the app host, so the dashboard entry point still works for them.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (host === APP_HOST && APP_HOST !== MARKETING_HOST && isPublicPath(pathname)) {
    if (pathname !== "/" || !request.cookies.get("aseo_session")) {
      return NextResponse.redirect(new URL(`${pathname}${search}`, MARKETING_URL), 301);
    }
  }

  // The homepage is public, so it must never fall through to the signed-out login redirect below.
  if (pathname === "/" || pathname === "/index.md") {
    const accept = request.headers.get("accept") ?? "";
    if (pathname.endsWith(".md") || accept.includes("text/markdown")) {
      const url = request.nextUrl.clone();
      url.pathname = "/agent-md/home";
      return NextResponse.rewrite(url, { headers: { Vary: "Accept" } });
    }
    return NextResponse.next({ headers: { Vary: "Accept" } });
  }

  if (AGENT_PAGE.test(pathname)) {
    const accept = request.headers.get("accept") ?? "";
    if (pathname.endsWith(".md") || accept.includes("text/markdown")) {
      const url = request.nextUrl.clone();
      url.pathname = `/agent-md${pathname.replace(/\.md$/, "").replace(/\/$/, "")}`;
      return NextResponse.rewrite(url, { headers: { Vary: "Accept" } });
    }
    return NextResponse.next({ headers: { Vary: "Accept" } });
  }

  if (isPublicPath(pathname)) return NextResponse.next();

  // Fast redirect for signed-out visitors. Real session checks happen in requireUser/requireSite.
  if (!request.cookies.get("aseo_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/index.md",
    "/pricing/:path*",
    "/about/:path*",
    "/alternatives/:path*",
    "/blog/:path*",
    "/changelog/:path*",
    "/docs/:path*",
    "/journey/:path*",
    "/legal/:path*",
    "/support/:path*",
    "/tools/:path*",
    "/newsletter/:path*",
    "/llms.txt",
    "/llms-full.txt",
    "/skill.md",
    "/onboard.md",
    "/sites/:path*",
  ],
};
