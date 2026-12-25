import { describe, expect, it, vi } from "vitest";
import type { Catalog, ReserveResult } from "../src/catalog-client.js";
import type { Order, OrderEvent, OrderStore } from "../src/model.js";
import { placeOrder } from "../src/orders.js";

const request = {
  items: [{ productId: "0192f000-0000-7000-8000-000000000001", quantity: 2 }],
  shippingAddress: { name: "Test Person", line1: "1 Example Street", city: "Sample", postalCode: "00000", country: "IN" },
};
const reserved: ReserveResult = {
  kind: "reserved",
  reservation: { currency: "USD", items: [{ ...request.items[0]!, name: "Mug", priceMinor: 500 }] },
};

function setup(result: ReserveResult) {
  const orders = new Map<string, Order>();
  const events: OrderEvent[] = [];
  const store: OrderStore = {
    async insert(order) {
      const key = `${order.userId}/${order.idempotencyKey}`;
      const existing = [...orders.values()].find((o) => `${o.userId}/${o.idempotencyKey}` === key);
      if (existing) return { order: existing, created: false };
      orders.set(order.id, order);
      return { order, created: true };
    },
    find: async (id) => orders.get(id),
    async transition(id, change) {
      const order = orders.get(id)!;
      if (order.status !== change.from) return false;
      orders.set(id, { ...order, status: change.to, totalMinor: change.totalMinor ?? order.totalMinor });
      if (change.event) events.push(change.event);
      return true;
    },
  };
  const catalog = { reserve: vi.fn(async () => result), release: vi.fn() } satisfies Catalog;
  return { deps: { store, catalog }, orders, events };
}

describe("idempotent orders", () => {
  it("returns the first order, reserves once and emits one event when a request repeats", async () => {
    const { deps, orders, events } = setup(reserved);
    const first = await placeOrder(deps, "user-1", "key-1", request, "trace");
    const again = await placeOrder(deps, "user-1", "key-1", request, "trace");

    expect(first.status).toBe(201);
    expect(again.order.id).toBe(first.order.id);
    expect(again.order.totalMinor).toBe(1000);
    expect(orders.size).toBe(1);
    expect(events).toHaveLength(1);
    expect(deps.catalog.reserve).toHaveBeenCalledTimes(1);
  });

  it("refuses a key reused with a different body", async () => {
    const { deps } = setup(reserved);
    await placeOrder(deps, "user-1", "key-1", request, "trace");
    const changed = { ...request, items: [{ ...request.items[0]!, quantity: 3 }] };
    await expect(placeOrder(deps, "user-1", "key-1", changed, "trace")).rejects.toMatchObject({
      status: 422,
      code: "idempotency_key_reused",
    });
  });

  it("stays PENDING when the catalog is unavailable", async () => {
    const { deps, events } = setup({ kind: "unavailable" });
    const { status, order } = await placeOrder(deps, "user-1", "key-1", request, "trace");
    expect([status, order.status]).toEqual([202, "PENDING"]);
    expect(events).toHaveLength(0);
  });

  it("rejects the order when stock runs out, also on a repeat", async () => {
    const { deps } = setup({ kind: "out_of_stock" });
    for (let i = 0; i < 2; i++) {
      await expect(placeOrder(deps, "user-1", "key-1", request, "trace")).rejects.toMatchObject({ status: 409 });
    }
  });
});
