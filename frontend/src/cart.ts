/** The cart lives only in the browser. */
import { useSyncExternalStore } from "react";
import type { Product } from "./api";

export interface CartLine {
  productId: string;
  name: string;
  priceMinor: number;
  currency: string;
  quantity: number;
}

const KEY = "atlas.cart";
const listeners = new Set<() => void>();
let lines: CartLine[] = load();

function load(): CartLine[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as CartLine[];
  } catch {
    return [];
  }
}

function save(next: CartLine[]) {
  lines = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addToCart(product: Product) {
  const existing = lines.find((l) => l.productId === product.id);
  if (existing) return setQuantity(product.id, existing.quantity + 1);
  const { id: productId, name, priceMinor, currency } = product;
  save([...lines, { productId, name, priceMinor, currency, quantity: 1 }]);
}

export function setQuantity(productId: string, quantity: number) {
  save(
    quantity < 1
      ? lines.filter((l) => l.productId !== productId)
      : lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(quantity, 10) } : l)),
  );
}

export const clearCart = () => save([]);

export function useCart(): CartLine[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => lines,
  );
}
