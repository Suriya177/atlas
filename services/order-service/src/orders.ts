import { createHash } from "node:crypto";
import { ApiError, uuidv7 } from "@atlas/shared";
import type { Catalog } from "./catalog-client.js";
import { orderEvent, type Order, type OrderStore } from "./model.js";

export interface NewOrder {
  items: { productId: string; quantity: number }[];
  shippingAddress: Record<string, unknown>;
}

export interface Deps {
  store: OrderStore;
  catalog: Catalog;
}

/** The same request gives the same hash, whatever the order of items or keys. */
export function requestHash(request: NewOrder): string {
  const canonical = {
    items: [...request.items]
      .sort((a, b) => a.productId.localeCompare(b.productId))
      .map((i) => [i.productId, i.quantity]),
    address: Object.entries(request.shippingAddress).sort(([a], [b]) => a.localeCompare(b)),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export type Settlement = "confirmed" | "out_of_stock" | "invalid" | "pending";

/**
 * Tries to decide a PENDING order. Used by the request handler and the
 * reconciler; conditional updates mean only one of them can win.
 */
export async function settle({ store, catalog }: Deps, order: Order, trace: string): Promise<Settlement> {
  const result = await catalog.reserve(
    order.id,
    order.items.map(({ productId, quantity }) => ({ productId, quantity })),
    trace,
  );

  if (result.kind === "reserved") {
    const { currency, items } = result.reservation;
    const totalMinor = items.reduce((sum, i) => sum + i.priceMinor * i.quantity, 0);
    await store.transition(order.id, {
      from: "PENDING",
      to: "CONFIRMED",
      totalMinor,
      currency,
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, productName: i.name, priceMinor: i.priceMinor })),
      event: orderEvent("order.confirmed", { ...order, totalMinor, currency }, trace),
    });
    return "confirmed";
  }

  if (result.kind === "out_of_stock" || result.kind === "invalid") {
    await store.transition(order.id, { from: "PENDING", to: "REJECTED" });
    return result.kind;
  }
  // Unavailable, or released because another path already cancelled the order.
  return "pending";
}

export async function placeOrder(
  deps: Deps,
  userId: string,
  idempotencyKey: string,
  request: NewOrder,
  trace: string,
): Promise<{ status: number; order: Order }> {
  const hash = requestHash(request);
  const { order, created } = await deps.store.insert({
    id: uuidv7(),
    userId,
    idempotencyKey,
    requestHash: hash,
    status: "PENDING",
    totalMinor: null,
    currency: null,
    shippingAddress: request.shippingAddress,
    items: request.items.map((i) => ({ ...i, productName: null, priceMinor: null })),
    createdAt: new Date(),
  });

  if (order.requestHash !== hash) {
    throw new ApiError(422, "idempotency_key_reused", "This key was used for a different request");
  }

  let settlement: Settlement | undefined;
  if (created) settlement = await settle(deps, order, trace);
  const current = created ? ((await deps.store.find(order.id))!) : order;

  if (settlement === "invalid") {
    throw new ApiError(422, "invalid_items", "A product does not exist or is not for sale", { orderId: order.id });
  }
  if (current.status === "REJECTED") {
    throw new ApiError(409, "out_of_stock", "Not enough stock", { orderId: order.id });
  }
  if (current.status === "PENDING") return { status: 202, order: current };
  return { status: current.status === "CANCELLED" ? 200 : 201, order: current };
}

export async function cancelOrder(store: OrderStore, userId: string, id: string, trace: string): Promise<Order> {
  const order = await store.find(id, userId);
  if (!order) throw new ApiError(404, "not_found", "No such order");
  if (order.status === "CANCELLED") return order;

  const cancelled = await store.transition(id, {
    from: "CONFIRMED",
    to: "CANCELLED",
    userId,
    releaseNeeded: true,
    event: orderEvent("order.cancelled", order, trace),
  });
  if (!cancelled) throw new ApiError(409, "invalid_state", "Only a confirmed order can be cancelled");
  return (await store.find(id, userId))!;
}
