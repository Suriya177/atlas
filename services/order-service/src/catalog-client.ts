import { serviceHeaders } from "@atlas/shared";

export interface Reservation {
  currency: string;
  items: { productId: string; name: string; quantity: number; priceMinor: number }[];
}

export type ReserveResult =
  | { kind: "reserved"; reservation: Reservation }
  | { kind: "out_of_stock" }
  | { kind: "invalid" }
  | { kind: "released" }
  | { kind: "unavailable" };

export interface Catalog {
  reserve(orderId: string, items: { productId: string; quantity: number }[], trace: string): Promise<ReserveResult>;
  release(orderId: string, trace: string): Promise<void>;
}

/** No retries here: the reconciler is the only retry layer. */
export function catalogClient(baseUrl: string, tokenFile: string): Catalog {
  const post = async (path: string, trace: string, body?: unknown) =>
    fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        ...(await serviceHeaders(tokenFile, trace)),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(1000),
    });

  return {
    async reserve(orderId, items, trace) {
      try {
        const response = await post("/internal/reservations", trace, { orderId, items });
        if (response.ok) return { kind: "reserved", reservation: (await response.json()) as Reservation };
        const { code } = (await response.json()) as { code?: string };
        if (code === "out_of_stock") return { kind: "out_of_stock" };
        if (code === "reservation_released") return { kind: "released" };
        if (code === "invalid_items") return { kind: "invalid" };
        return { kind: "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async release(orderId, trace) {
      const response = await post(`/internal/reservations/${orderId}/release`, trace);
      if (!response.ok) throw new Error(`release failed with ${response.status}`);
    },
  };
}
