// Meta (Facebook) Pixel wrapper — runs alongside GA4 (gtag.ts) and shares
// the same cookie-consent choice. The pixel ID is public (it's in every
// page's HTML anyway), so it's hard-coded with an env override, same
// reasoning as GA_ID: NEXT_PUBLIC_* is inlined at build time and the Docker
// build doesn't receive .env.production.
//
// Not consent-gated (owner's decision): the pixel loads for every visitor
// on first render, independent of the cookie banner, which now only
// controls GA4's cookies. Never queue fbq('consent', 'revoke') before
// init — the current fbevents.js stalls on it and never loads the pixel
// config (that bug kept the first version from sending anything).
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

// Meta's base-code snippet, verbatim in behaviour: queues the raw
// `arguments` object (fbevents.js replays exactly that) and injects the
// library. No PageView here — AnalyticsProvider sends it per route.
export function initMetaPixel() {
  if (!META_PIXEL_ID || typeof window === "undefined" || window.fbq) return;
  const n = function () {
    // eslint-disable-next-line prefer-rest-params, prefer-spread
    if (n.callMethod) n.callMethod.apply(n, arguments as unknown as unknown[]);
    // eslint-disable-next-line prefer-rest-params
    else n.queue.push(arguments);
  } as unknown as Fbq;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  window.fbq = n;
  if (!window._fbq) window._fbq = n;
  const script = document.createElement("script");
  script.async = true;
  script.src = META_PIXEL_SRC;
  document.head.appendChild(script);
  n("init", META_PIXEL_ID);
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

// Custom (non-standard) events — used for per-shop checkout/purchase
// attribution (see analytics/events.ts). Meta can't optimise on a custom
// event directly; wrap it in a Custom Conversion (rule on `brand`) instead.
export function metaTrackCustom(event: string, params?: Record<string, unknown>, eventID?: string) {
  if (!ready()) return;
  if (eventID) window.fbq!("trackCustom", event, params, { eventID });
  else window.fbq!("trackCustom", event, params);
}
