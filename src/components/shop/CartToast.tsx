"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/money";
import type { BrandSlug } from "@/lib/brands";
import { ProductImage } from "./ProductImage";

// "Added to cart" confirmation. Any add-to-cart (AddToCartForm today) calls
// showCartToast() after a successful add; this listens for the event, so
// there's no context to thread through. Mounted once in providers.tsx.
// Bottom-right on desktop, full-width bottom sheet on mobile, auto-hides
// after 4s (paused while hovered/focused).

const EVENT = "hc-cart-added";
const DURATION_MS = 4000;

export interface CartToastItem {
  brand: BrandSlug;
  name: string;
  price: number;
  imageUrl: string | null;
}

export function showCartToast(item: CartToastItem) {
  window.dispatchEvent(new CustomEvent<CartToastItem>(EVENT, { detail: item }));
}

export function CartToast() {
  const t = useTranslations("product");
  const [item, setItem] = useState<CartToastItem | null>(null);
  const [entered, setEntered] = useState(false);
  const [paused, setPaused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function hide() {
    setEntered(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setItem(null), 200);
  }

  useEffect(() => {
    function onAdded(e: Event) {
      if (timer.current) clearTimeout(timer.current);
      setItem((e as CustomEvent<CartToastItem>).detail);
      setEntered(false);
      // Next frame so the slide-in transition runs even when re-shown.
      requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    }
    window.addEventListener(EVENT, onAdded);
    return () => window.removeEventListener(EVENT, onAdded);
  }, []);

  useEffect(() => {
    if (!item || !entered || paused) return;
    const id = setTimeout(hide, DURATION_MS);
    return () => clearTimeout(id);
  }, [item, entered, paused]);

  if (!item) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`fixed inset-x-3 bottom-3 z-[60] border border-neutral-200 bg-white p-4 shadow-[0_20px_50px_rgba(0,0,0,0.18)] transition-all duration-200 ease-out sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px] ${
        entered ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-[11px] tracking-widest text-neutral-900 uppercase">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-[var(--brand-accent,#111)]">
            <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t("addedToCart")}
        </p>
        <button
          type="button"
          onClick={hide}
          aria-label={t("close")}
          className="-m-2 inline-flex h-9 w-9 items-center justify-center text-neutral-500 hover:text-neutral-900"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
            <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden bg-neutral-50">
          <ProductImage src={item.imageUrl} alt={item.name} sizes="64px" className="object-contain p-1.5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-neutral-900">{item.name}</p>
          <p className="text-[13px] text-neutral-600">{formatMoney(item.price)}</p>
        </div>
      </div>

      <Link
        href={`/${item.brand}/cart`}
        onClick={hide}
        className="mt-4 flex min-h-11 items-center justify-center bg-[var(--brand-accent,#111)] px-4 text-[11px] tracking-[0.14em] text-white uppercase hover:opacity-90"
      >
        {t("viewCart")}
      </Link>
    </div>
  );
}
