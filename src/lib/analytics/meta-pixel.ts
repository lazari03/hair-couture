// Meta (Facebook) Pixel wrapper — runs alongside GA4 (gtag.ts) and shares
// the same cookie-consent choice. The pixel ID is public (it's in every
// page's HTML anyway), so it's hard-coded with an env override, same
// reasoning as GA_ID: NEXT_PUBLIC_* is inlined at build time and the Docker
// build doesn't receive .env.production.
//
// Consent: nothing Meta-related exists on the page — no fbevents.js, no
// fbq — until the visitor accepts cookies. Only then is Meta's own snippet
// run (stub + script + init). We don't use `fbq('consent', 'revoke')`
// before init: the current fbevents.js stalls on it and never loads the
// pixel config, even after a later 'grant' (verified against the live lib).
// A later Decline (the choice is re-asked every 24h) revokes after init,
// which fbevents does handle.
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

let granted = false;

function ready(): boolean {
  return granted && typeof window !== "undefined" && typeof window.fbq === "function";
}

// Meta's base-code snippet, verbatim in behaviour: queues the raw
// `arguments` object (fbevents.js replays exactly that) and injects the
// library. No PageView here — the caller sends it.
function loadPixel() {
  if (window.fbq) return;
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

export function applyMetaConsent(isGranted: boolean) {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  granted = isGranted;
  if (isGranted) {
    if (window.fbq) window.fbq("consent", "grant");
    else loadPixel();
  } else if (window.fbq) {
    window.fbq("consent", "revoke");
  }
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
