"use client";
import { useMemo, useSyncExternalStore } from "react";
import type { CartLineInput } from "@/lib/contract";

/** What the browser keeps: choices only. Prices are never stored; they always come from the server. */
export type CartLine = CartLineInput & { key: string; /** Name when added, so a line can still be described if the product is removed. */ label?: string };

export const newLineKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const EVENT = "sk-cart";
const storageKey = (clientId: number) => `sk-cart-${clientId}`;

const isLine = (v: unknown): v is CartLine => {
  const l = v as CartLine;
  return !!l && typeof l === "object" && typeof l.key === "string" && typeof l.productSlug === "string"
    && typeof l.notes === "string" && Array.isArray(l.items)
    && l.items.every((i) => i && typeof i.quantity === "number" && (i.variantId === null || typeof i.variantId === "number"));
};

function parse(raw: string | null): CartLine[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter(isLine) : [];
  } catch {
    return [];
  }
}

function read(clientId: number) {
  try { return localStorage.getItem(storageKey(clientId)) ?? "[]"; } catch { return "[]"; }
}

/** Returns false when the browser refuses to store the cart. */
export function saveCart(clientId: number, change: (lines: CartLine[]) => CartLine[]) {
  try {
    localStorage.setItem(storageKey(clientId), JSON.stringify(change(parse(read(clientId)))));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}

const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener("storage", fn); };
};

/** null until the browser has read its storage. */
export function useCart(clientId: number): CartLine[] | null {
  const raw = useSyncExternalStore(subscribe, () => read(clientId), () => null);
  return useMemo(() => (raw === null ? null : parse(raw)), [raw]);
}
