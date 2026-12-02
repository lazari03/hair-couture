import createMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { auth } from "./lib/auth";

const intlMiddleware = createMiddleware(routing);

// Visitors from Albanian-speaking countries land on /sq even when their
// browser/phone is set to English (common in AL/XK). Cloudflare adds
// CF-IPCountry to every request; Caddy passes it through. An explicit
// choice made with the language switcher (NEXT_LOCALE cookie) always wins,
// and everyone else falls through to next-intl's Accept-Language detection
// (default: en). Only unprefixed paths ("/", "/balmain", ...) are touched,
// so /en/... and /sq/... links are never redirected.
const ALBANIAN_COUNTRIES = new Set(["AL", "XK"]);

function hasLocalePrefix(pathname: string) {
  const first = pathname.split("/")[1];
  return (routing.locales as readonly string[]).includes(first);
}

// /admin is a separate, non-localized section — gate it here instead of in
// the i18n middleware (skills/auth.md: server-side session check, not a
// client-side redirect). Everything else keeps going through next-intl.
export default auth((req) => {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login") return NextResponse.next();
    if (!req.auth) {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    return NextResponse.next();
  }

  if (
    !hasLocalePrefix(pathname) &&
    !req.cookies.has("NEXT_LOCALE") &&
    ALBANIAN_COUNTRIES.has(req.headers.get("cf-ipcountry")?.toUpperCase() ?? "")
  ) {
    const url = req.nextUrl.clone();
    url.pathname = `/sq${pathname === "/" ? "" : pathname}`;
    // 307: per-visitor decision, must never be cached by browsers or CDNs.
    const res = NextResponse.redirect(url, 307);
    res.headers.set("Vary", "CF-IPCountry, Cookie");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  return intlMiddleware(req);
});

export const config = {
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};
