// Typed per-event GA4 helpers, one per tracked interaction. Shapes GA4's
// recommended ecommerce param names (currency/value/items) so the events
// feed GA4's built-in ecommerce reports (e.g. "most sold product") without
// a bespoke sales-ranking feature.

import { contentGroup, track } from "./gtag";
import { metaTrack } from "./meta-pixel";
import type { BrandSlug } from "@/lib/brands";

export interface TrackableItem {
  productId: string;
  name: string;
  category?: string;
  price: number;
  qty?: number;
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

function toGaItems(items: TrackableItem[], brand?: BrandSlug) {
  return items.map((i) => ({
    item_id: i.productId,
    item_name: i.name,
    item_brand: brand ? contentGroup(brand) : undefined,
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
  metaTrack("ViewContent", { ...toMetaParams([item], brand, item.price), content_name: item.name, content_category: item.category });
}

export function trackAddToCart(item: TrackableItem, brand: BrandSlug) {
  const value = item.price * (item.qty ?? 1);
  track("add_to_cart", { currency: "ALL", value, brand, items: toGaItems([item], brand) });
  metaTrack("AddToCart", { ...toMetaParams([item], brand, value), content_name: item.name });
}

export function trackCheckoutButtonClick(brand: BrandSlug) {
  track("checkout_button_click", { brand });
}

export function trackBeginCheckout(items: TrackableItem[], brand: BrandSlug) {
  const value = items.reduce((sum, i) => sum + i.price * (i.qty ?? 1), 0);
  track("begin_checkout", { currency: "ALL", value, brand, items: toGaItems(items, brand) });
  metaTrack("InitiateCheckout", toMetaParams(items, brand, value));
}

export function trackPurchase(orderId: string, items: TrackableItem[], value: number, brand: BrandSlug) {
  track("purchase", { transaction_id: orderId, currency: "ALL", value, brand, items: toGaItems(items, brand) });
  // eventID = order ID so a later server-side (Conversions API) Purchase dedupes.
  metaTrack("Purchase", { ...toMetaParams(items, brand, value), order_id: orderId }, `purchase_${orderId}`);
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
