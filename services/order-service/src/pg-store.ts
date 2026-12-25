import { transaction, type Pool, type Queryable } from "@atlas/shared";
import type { Order, OrderStore } from "./model.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadOrders(db: Queryable, rows: any[]): Promise<Order[]> {
  if (rows.length === 0) return [];
  const items = await db.query(
    "SELECT * FROM orders.item WHERE order_id = ANY($1) ORDER BY product_id",
    [rows.map((r) => r.id)],
  );
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    idempotencyKey: row.idempotency_key,
    requestHash: row.request_hash,
    status: row.status,
    totalMinor: row.total_minor === null ? null : Number(row.total_minor),
    currency: row.currency,
    shippingAddress: row.shipping_address,
    createdAt: row.created_at,
    items: items.rows
      .filter((i: any) => i.order_id === row.id)
      .map((i: any) => ({
        productId: i.product_id,
        quantity: i.quantity,
        productName: i.product_name,
        priceMinor: i.price_minor === null ? null : Number(i.price_minor),
      })),
  }));
}

export function pgOrderStore(pool: Pool): OrderStore {
  const find: OrderStore["find"] = async (id, userId) => {
    const { rows } = await pool.query(
      `SELECT * FROM orders."order" WHERE id = $1 AND ($2::uuid IS NULL OR user_id = $2)`,
      [id, userId ?? null],
    );
    return (await loadOrders(pool, rows))[0];
  };

  return {
    find,

    async insert(order) {
      const created = await transaction(pool, async (db) => {
        const result = await db.query(
          `INSERT INTO orders."order" (id, user_id, idempotency_key, request_hash, status, shipping_address)
           VALUES ($1, $2, $3, $4, 'PENDING', $5) ON CONFLICT (user_id, idempotency_key) DO NOTHING`,
          [order.id, order.userId, order.idempotencyKey, order.requestHash, order.shippingAddress],
        );
        if (result.rowCount === 0) return false;
        for (const item of order.items) {
          await db.query("INSERT INTO orders.item (order_id, product_id, quantity) VALUES ($1, $2, $3)", [
            order.id, item.productId, item.quantity,
          ]);
        }
        return true;
      });
      if (created) return { order, created };

      const { rows } = await pool.query(
        `SELECT * FROM orders."order" WHERE user_id = $1 AND idempotency_key = $2`,
        [order.userId, order.idempotencyKey],
      );
      return { order: (await loadOrders(pool, rows))[0]!, created };
    },

    async transition(id, change) {
      return transaction(pool, async (db) => {
        const result = await db.query(
          `UPDATE orders."order" SET status = $3,
             total_minor = COALESCE($4, total_minor), currency = COALESCE($5, currency),
             release_needed = release_needed OR $6, next_attempt_at = NULL, updated_at = now()
           WHERE id = $1 AND status = $2 AND ($7::uuid IS NULL OR user_id = $7)`,
          [id, change.from, change.to, change.totalMinor ?? null, change.currency ?? null,
            change.releaseNeeded ?? false, change.userId ?? null],
        );
        if (result.rowCount !== 1) return false;
        for (const item of change.items ?? []) {
          await db.query(
            "UPDATE orders.item SET product_name = $3, price_minor = $4 WHERE order_id = $1 AND product_id = $2",
            [id, item.productId, item.productName, item.priceMinor],
          );
        }
        if (change.event) {
          await db.query("INSERT INTO orders.outbox (event_id, event_type, payload) VALUES ($1, $2, $3)", [
            change.event.event_id, change.event.event_type, change.event,
          ]);
        }
        return true;
      });
    },
  };
}
