import { uuidv7 } from "@atlas/shared";

export type OrderStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "CANCELLED" | "SHIPPED" | "DELIVERED";

export interface OrderItem {
  productId: string;
  quantity: number;
  productName: string | null;
  priceMinor: number | null;
}

export interface Order {
  id: string;
  userId: string;
  idempotencyKey: string;
  requestHash: string;
  status: OrderStatus;
  totalMinor: number | null;
  currency: string | null;
  shippingAddress: Record<string, unknown>;
  items: OrderItem[];
  createdAt: Date;
}

export interface OrderEvent {
  event_id: string;
  event_type: "order.confirmed" | "order.cancelled" | "order.shipped";
  version: 1;
  occurred_at: string;
  traceparent: string;
  data: { order_id: string; user_id: string; total_minor: number | null; currency: string | null };
}

/** Events carry identifiers and amounts only, never contact details. */
export function orderEvent(type: OrderEvent["event_type"], order: Order, traceparent: string): OrderEvent {
  return {
    event_id: uuidv7(),
    event_type: type,
    version: 1,
    occurred_at: new Date().toISOString(),
    traceparent,
    data: { order_id: order.id, user_id: order.userId, total_minor: order.totalMinor, currency: order.currency },
  };
}

export interface Transition {
  from: OrderStatus;
  to: OrderStatus;
  userId?: string;
  event?: OrderEvent;
  releaseNeeded?: boolean;
  totalMinor?: number;
  currency?: string;
  items?: OrderItem[];
}

export interface OrderStore {
  /** Inserts a PENDING order, or returns the one already holding this user's key. */
  insert(order: Order): Promise<{ order: Order; created: boolean }>;
  find(id: string, userId?: string): Promise<Order | undefined>;
  /** Applies only if the order is still in `from`, with its event in the same transaction. */
  transition(id: string, change: Transition): Promise<boolean>;
}
