// Typed per-event GA4 helpers, one per tracked interaction. Shapes GA4's
// recommended ecommerce param names (currency/value/items) so the events
// feed GA4's built-in ecommerce reports (e.g. "most sold product") without
// a bespoke sales-ranking feature.

import { contentGroup, track } from "./gtag";
import { metaTrack, metaTrackCustom } from "./meta-pixel";
import type { BrandSlug } from "@/lib/brands";

export interface TrackableItem {
  productId: string;
  name: string;
  category?: string;
  price: number;
  qty?: number;
  /** The product's own shop. Set it wherever items from several shops can
   *  mix (cart/checkout) — otherwise the page's brand is assumed. */
  brand?: BrandSlug;
}

// Meta Pixel standard-event params (catalog-ready: content_ids match
// product IDs). Each GA4 commerce helper below also fires the Meta
// equivalent so both platforms see the same funnel.
function toMetaParams(items: TrackableItem[], brand: BrandSlug, value: number) {
  return {
    content_ids: items.map((i) => i.productId),
    content_type: "product",
    contents: items.map((i) => ({ id: i.productId, quantity: i.qty ?? 1, item_price: i.price })),
    num_items: items.reduce((n, i) => n + (i.qty ?? 1), 0),
    currency: "ALL",
    value,
    brand,
  };
}

// ---------------------------------------------------------------------------
// Why shop names are in Meta EVENT NAMES (e.g. AddToCart_Balmain):
// this pixel runs in Meta's restricted "Core setup" (Meta applies it to
// health/beauty-classified datasets). Verified on the live site: every
// request reaches Meta with the URL cut to https://haircouture.al (no
// /balmain path, no referrer) and every non-standard parameter removed
// (brand, content_name, content_category, order_id, ...). Only standard
// params (content_ids, contents, num_items, value, currency) and the event
// NAME survive. So "URL contains balmain" rules never match, and a
// "brand equals ..." rule has nothing to read — the shop has to be in the
// event name. Custom Conversion per shop = "Event: AddToCart_Balmain", no
// rule needed.
// ---------------------------------------------------------------------------
const META_BRAND_SUFFIX: Record<BrandSlug, string> = {
  balmain: "Balmain",
  eloure: "Eloure",
  "eau-de-1974": "Eau1974",
};

function metaBrandEvent(base: string, brand: BrandSlug, params: Record<string, unknown>, eventID?: string) {
  metaTrackCustom(`${base}_${META_BRAND_SUFFIX[brand]}`, params, eventID);
}

function toGaItems(items: TrackableItem[], brand?: BrandSlug) {
  return items.map((i) => ({
    item_id: i.productId,
    item_name: i.name,
    item_brand: (i.brand ?? brand) ? contentGroup(i.brand ?? brand) : undefined,
    item_category: i.category,
    price: i.price,
    quantity: i.qty ?? 1,
  }));
}

export function trackBrandSelect(brand: BrandSlug) {
  track("brand_select", { brand });
}

export function trackViewItem(item: TrackableItem, brand: BrandSlug) {
  track("view_item", { currency: "ALL", value: item.price, brand, items: toGaItems([item], brand) });
  const params = { ...toMetaParams([item], brand, item.price), content_name: item.name, content_category: item.category };
  metaTrack("ViewContent", params);
  metaBrandEvent("ViewContent", brand, params);
}

export function trackAddToCart(item: TrackableItem, brand: BrandSlug) {
  const value = item.price * (item.qty ?? 1);
  track("add_to_cart", { currency: "ALL", value, brand, items: toGaItems([item], brand) });
  const params = { ...toMetaParams([item], brand, value), content_name: item.name };
  metaTrack("AddToCart", params);
  metaBrandEvent("AddToCart", brand, params);
}

export function trackCheckoutButtonClick(brand: BrandSlug) {
  track("checkout_button_click", { brand });
}

// ---------------------------------------------------------------------------
// Checkout is shared by all three shops: one cart, one order, reachable from
// any /<brand>/checkout URL. The URL's brand only says where checkout was
// opened; what was bought comes from each cart line's own brand.
//
// Meta, per checkout step (shop in the NAME — see metaBrandEvent above):
//   InitiateCheckout             1× whole cart (standard, for optimisation)
//   CheckoutOpenedOn_<Shop>      1× — the shop whose URL checkout was opened on
//   InitiateCheckout_<Shop>      1× per shop in the cart, that shop's items/value
//   Purchase                     1× whole order (standard; order count + revenue)
//   Purchase_<Shop>              1× per shop in the order, that shop's value share
//   ProductSold_<Shop>           1× per UNIT sold — Meta counts events, never
//                                quantities, so 3 Éloure + 3 Balmain must be
//                                3 + 3 events to show as 3 sold per shop.
// Values: discount + shipping are split pro-rata by subtotal, so the per-shop
// values (and the per-unit values) add up to the order total.
// GA4 keeps full params, with item_brand per item.
// ---------------------------------------------------------------------------

function lineTotal(i: TrackableItem) {
  return i.price * (i.qty ?? 1);
}

function groupByBrand(items: TrackableItem[], fallback: BrandSlug) {
  const groups = new Map<BrandSlug, TrackableItem[]>();
  for (const i of items) {
    const b = i.brand ?? fallback;
    groups.set(b, [...(groups.get(b) ?? []), i]);
  }
  return groups;
}

// Splits `value` across shops in proportion to each shop's subtotal, rounded
// to whole lek; the last shop absorbs rounding so shares sum to `value`.
function brandShares(groups: Map<BrandSlug, TrackableItem[]>, value: number) {
  const entries = [...groups.entries()];
  const subtotal = entries.reduce((s, [, its]) => s + its.reduce((n, i) => n + lineTotal(i), 0), 0);
  let allocated = 0;
  return entries.map(([brand, its], idx) => {
    const brandSubtotal = its.reduce((n, i) => n + lineTotal(i), 0);
    const share =
      idx === entries.length - 1
        ? value - allocated
        : subtotal > 0
          ? Math.round((value * brandSubtotal) / subtotal)
          : 0;
    allocated += share;
    return { brand, items: its, value: share };
  });
}

// Kept on GA4 events (GA4 doesn't strip them); harmless but stripped on Meta.
function cartBrandParams(groups: Map<BrandSlug, TrackableItem[]>, checkoutFrom: BrandSlug) {
  const brands = [...groups.keys()];
  return {
    brand: brands.length === 1 ? brands[0] : "mixed",
    brands: brands.join(","),
    brand_count: brands.length,
    checkout_from: checkoutFrom,
  };
}

export function trackBeginCheckout(items: TrackableItem[], checkoutFrom: BrandSlug) {
  const value = items.reduce((sum, i) => sum + lineTotal(i), 0);
  const groups = groupByBrand(items, checkoutFrom);

  track("begin_checkout", { currency: "ALL", value, ...cartBrandParams(groups, checkoutFrom), items: toGaItems(items, checkoutFrom) });

  metaTrack("InitiateCheckout", toMetaParams(items, checkoutFrom, value));
  metaBrandEvent("CheckoutOpenedOn", checkoutFrom, toMetaParams(items, checkoutFrom, value));
  for (const share of brandShares(groups, value)) {
    metaBrandEvent("InitiateCheckout", share.brand, toMetaParams(share.items, share.brand, share.value));
  }
}

export function trackPurchase(orderId: string, items: TrackableItem[], value: number, checkoutFrom: BrandSlug) {
  const groups = groupByBrand(items, checkoutFrom);

  track("purchase", { transaction_id: orderId, currency: "ALL", value, ...cartBrandParams(groups, checkoutFrom), items: toGaItems(items, checkoutFrom) });

  // eventIDs are stable per order so a later server-side (Conversions API)
  // send of the same events dedupes.
  metaTrack("Purchase", toMetaParams(items, checkoutFrom, value), `purchase_${orderId}`);
  for (const share of brandShares(groups, value)) {
    metaBrandEvent("Purchase", share.brand, toMetaParams(share.items, share.brand, share.value), `purchase_${orderId}_${share.brand}`);
  }

  const subtotal = items.reduce((sum, i) => sum + lineTotal(i), 0);
  const ratio = subtotal > 0 ? value / subtotal : 0;
  for (const i of items) {
    const brand = i.brand ?? checkoutFrom;
    const unitValue = Math.round(i.price * ratio);
    for (let unit = 1; unit <= (i.qty ?? 1); unit++) {
      metaBrandEvent(
        "ProductSold",
        brand,
        {
          content_ids: [i.productId],
          content_type: "product",
          contents: [{ id: i.productId, quantity: 1, item_price: unitValue }],
          num_items: 1,
          currency: "ALL",
          value: unitValue,
        },
        `sold_${orderId}_${i.productId}_${unit}`,
      );
    }
  }
}

export function trackSearch(term: string, brand: BrandSlug) {
  track("search", { search_term: term, brand });
  metaTrack("Search", { search_string: term, brand });
}

export function trackNewsletterSignup(brand: BrandSlug) {
  track("newsletter_signup", { brand });
  // Meta's spec lists "signing up for an email subscription" under CompleteRegistration.
  metaTrack("CompleteRegistration", { content_name: "newsletter", brand });
}

// Successful contact-form submission (not just a click on a contact link).
// GA4's recommended generate_lead; Meta's Lead = "submitting a form".
export function trackContactFormSubmit(brand: BrandSlug) {
  track("generate_lead", { brand, source: "contact_form" });
  metaTrack("Lead", { content_name: "contact_form", brand });
}

export function trackContactClick(brand: BrandSlug) {
  track("contact_click", { brand });
  metaTrack("Contact", { brand });
}

export function trackScrollDepth(percent: number, brand?: BrandSlug) {
  track("scroll", { percent_scrolled: percent, brand });
}

// "Sale" gets its own event name (in addition to whatever generic click/view
// event triggered it) so it's a one-click GA4 report, not a filter someone
// has to remember to apply on category="Sale".
export function trackSaleClick(brand: BrandSlug, source: string) {
  track("sale_click", { brand, source });
}

export function trackMenuLinkClick(label: string, brand: BrandSlug, source: "desktop" | "mobile") {
  track("menu_link_click", { label, brand, source });
  if (label === "Sale") trackSaleClick(brand, `menu_${source}`);
}

// Fired by every place a category filter link/select can be activated —
// shop sidebar, mobile select, footer, homepage category tiles — same
// event name regardless of source, `source` param tells them apart in GA4.
export function trackCategoryClick(category: string, brand: BrandSlug, source: string) {
  track("category_click", { category, brand, source });
  if (category === "Sale") trackSaleClick(brand, source);
}

// Fired once per shop-listing render (any entry path: click, direct link,
// back/forward, bookmark) so "most visited category" isn't just "most
// clicked link" — a page_view with a query param wouldn't roll up cleanly
// in GA4's reports the way a dedicated event with a `category` param does.
export function trackViewCategory(category: string | undefined, brand: BrandSlug, resultCount: number) {
  track("view_category", { category: category ?? "all", brand, result_count: resultCount });
  if (category === "Sale") track("sale_view", { brand, result_count: resultCount });
}

export function trackBannerClick(bannerId: string, brand: BrandSlug, label: string) {
  track("banner_click", { banner_id: bannerId, brand, label });
}
