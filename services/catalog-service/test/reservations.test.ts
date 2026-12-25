import { describe, expect, it } from "vitest";
import { release, reserve, type ReservationStore, type ReservedItem } from "../src/reservations.js";

const A = "product-a";
const B = "product-b";

/** In-memory store whose transactions roll back on error, like the database. */
function memoryStore(stock: Record<string, number>) {
  let data = { stock, states: {} as Record<string, "RESERVED" | "RELEASED">, items: {} as Record<string, ReservedItem[]> };
  const store: ReservationStore = {
    async transaction(work) {
      const draft = structuredClone(data);
      const result = await work({
        create: async (id, state) => (draft.states[id] ? false : ((draft.states[id] = state), true)),
        state: async (id) => draft.states[id]!,
        items: async (id) => draft.items[id] ?? [],
        takeStock: async (productId, quantity) => {
          if ((draft.stock[productId] ?? 0) < quantity) return undefined;
          draft.stock[productId]! -= quantity;
          return { productId, name: productId, priceMinor: 100, currency: "USD" };
        },
        isSellable: async (productId) => productId in draft.stock,
        addItem: async (id, item) => void (draft.items[id] ??= []).push(item),
        markReleased: async (id) => (draft.states[id] === "RESERVED" ? ((draft.states[id] = "RELEASED"), true) : false),
        returnStock: async (productId, quantity) => void (draft.stock[productId]! += quantity),
      });
      data = draft;
      return result;
    },
  };
  return { store, stock: () => data.stock };
}

describe("reservations", () => {
  it("takes stock once however often the same order is reserved", async () => {
    const { store, stock } = memoryStore({ [A]: 5 });
    const first = await reserve(store, "o1", [{ productId: A, quantity: 2 }]);
    const second = await reserve(store, "o1", [{ productId: A, quantity: 2 }]);
    expect(second).toEqual(first);
    expect(stock()[A]).toBe(3);
  });

  it("takes nothing when any line is short", async () => {
    const { store, stock } = memoryStore({ [A]: 5, [B]: 0 });
    const lines = [{ productId: A, quantity: 1 }, { productId: B, quantity: 1 }];
    await expect(reserve(store, "o1", lines)).rejects.toMatchObject({ code: "out_of_stock" });
    expect(stock()).toEqual({ [A]: 5, [B]: 0 });
  });

  it("returns stock once on release", async () => {
    const { store, stock } = memoryStore({ [A]: 5 });
    await reserve(store, "o1", [{ productId: A, quantity: 2 }]);
    await release(store, "o1");
    await release(store, "o1");
    expect(stock()[A]).toBe(5);
  });

  it("blocks a reservation that arrives after its release", async () => {
    const { store, stock } = memoryStore({ [A]: 5 });
    await release(store, "o1");
    await expect(reserve(store, "o1", [{ productId: A, quantity: 1 }])).rejects.toMatchObject({
      code: "reservation_released",
    });
    expect(stock()[A]).toBe(5);
  });
});
