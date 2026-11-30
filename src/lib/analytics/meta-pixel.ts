// Meta (Facebook) Pixel wrapper — runs alongside GA4 (gtag.ts) and shares
// the same cookie-consent choice. The pixel ID is public (it's in every
// page's HTML anyway), so it's hard-coded with an env override, same
// reasoning as GA_ID: NEXT_PUBLIC_* is inlined at build time and the Docker
// build doesn't receive .env.production.
//
// Consent: the pixel is initialised with consent *revoked*, which makes
// fbevents.js hold every event in memory and send nothing (no cookies, no
// requests to Meta) until `fbq('consent', 'grant')`. On Accept, the queued
// PageView/events for the current page flush; on Decline nothing is sent.
//
// Every function no-ops on the server or when the pixel ID is empty.

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1885970309209820";
export const META_PIXEL_SRC = "https://connect.facebook.net/en_US/fbevents.js";

function ready(): boolean {
  return Boolean(META_PIXEL_ID) && typeof window !== "undefined" && typeof window.fbq === "function";
}

// The official snippet's queue stub, minus its script injection (next/script
// loads fbevents.js in AnalyticsProvider). Calls made before the library
// arrives are queued and replayed by it.
export function initMetaPixel() {
  if (!META_PIXEL_ID || typeof window === "undefined" || window.fbq) return;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue.push(args);
  } as Fbq;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  window.fbq = n;
  if (!window._fbq) window._fbq = n;

  n("consent", "revoke");
  n("init", META_PIXEL_ID);
}

export function applyMetaConsent(granted: boolean) {
  if (!ready()) return;
  window.fbq!("consent", granted ? "grant" : "revoke");
}

// No automatic PageView in init — App Router navigations don't reload the
// page, so AnalyticsProvider calls this on every route change instead
// (including the first render).
export function metaPageView() {
  if (!ready()) return;
  window.fbq!("track", "PageView");
}

// Standard events (ViewContent, AddToCart, Purchase, ...) feed Meta's
// conversion optimisation. `eventID` dedupes against a future
// Conversions API (server-side) send of the same event.
export function metaTrack(event: string, params?: Record<string, unknown>, eventID?: string) {
  if (!ready()) return;
  if (eventID) window.fbq!("track", event, params, { eventID });
  else window.fbq!("track", event, params);
}
