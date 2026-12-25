import { ApiError } from "@atlas/shared";

export interface Line {
  productId: string;
  quantity: number;
}

export interface ReservedItem extends Line {
  name: string;
  priceMinor: number;
  currency: string;
}

/** Database operations for one reservation, all inside the same transaction. */
export interface ReservationTx {
  /** Records the reservation. False when the order already has one. */
  create(orderId: string, state: "RESERVED" | "RELEASED"): Promise<boolean>;
  state(orderId: string): Promise<"RESERVED" | "RELEASED">;
  items(orderId: string): Promise<ReservedItem[]>;
  /** Decrements stock only if enough remains, and returns the product. */
  takeStock(productId: string, quantity: number): Promise<Omit<ReservedItem, "quantity"> | undefined>;
  isSellable(productId: string): Promise<boolean>;
  addItem(orderId: string, item: ReservedItem): Promise<void>;
  /** RESERVED -> RELEASED. False when it was not reserved. */
  markReleased(orderId: string): Promise<boolean>;
  returnStock(productId: string, quantity: number): Promise<void>;
}

export interface ReservationStore {
  transaction<T>(work: (tx: ReservationTx) => Promise<T>): Promise<T>;
}

/** Updating products in one fixed order means two reservations cannot deadlock. */
const byProduct = <T extends Line>(lines: T[]) => [...lines].sort((a, b) => a.productId.localeCompare(b.productId));

/** Idempotent by order ID: a repeat returns the first result. Throwing rolls everything back. */
export async function reserve(store: ReservationStore, orderId: string, lines: Line[]): Promise<ReservedItem[]> {
  return store.transaction(async (tx) => {
    if (!(await tx.create(orderId, "RESERVED"))) {
      if ((await tx.state(orderId)) === "RELEASED") {
        throw new ApiError(409, "reservation_released", "This order's reservation was released");
      }
      return tx.items(orderId);
    }

    const reserved: ReservedItem[] = [];
    for (const line of byProduct(lines)) {
      const product = await tx.takeStock(line.productId, line.quantity);
      if (!product) {
        if (!(await tx.isSellable(line.productId))) {
          throw new ApiError(422, "invalid_items", "A product does not exist or is not for sale");
        }
        throw new ApiError(409, "out_of_stock", "Not enough stock", { productId: line.productId });
      }
      const item = { ...product, quantity: line.quantity };
      await tx.addItem(orderId, item);
      reserved.push(item);
    }
    if (new Set(reserved.map((i) => i.currency)).size > 1) {
      throw new ApiError(422, "invalid_items", "All products must use the same currency");
    }
    return reserved;
  });
}

/** Releasing an unknown order records it as released, which blocks a late reservation. */
export async function release(store: ReservationStore, orderId: string): Promise<ReservedItem[]> {
  return store.transaction(async (tx) => {
    if (await tx.create(orderId, "RELEASED")) return [];
    if (!(await tx.markReleased(orderId))) return [];
    const items = byProduct(await tx.items(orderId));
    for (const item of items) await tx.returnStock(item.productId, item.quantity);
    return items;
  });
}
