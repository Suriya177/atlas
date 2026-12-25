import { transaction, type Pool, type PoolClient } from "@atlas/shared";
import type { ReservationStore, ReservationTx, ReservedItem } from "./reservations.js";

function reservationTx(db: PoolClient): ReservationTx {
  return {
    async create(orderId, state) {
      const result = await db.query(
        "INSERT INTO catalog.reservation (order_id, state) VALUES ($1, $2) ON CONFLICT (order_id) DO NOTHING",
        [orderId, state],
      );
      return result.rowCount === 1;
    },
    async state(orderId) {
      const result = await db.query("SELECT state FROM catalog.reservation WHERE order_id = $1", [orderId]);
      return result.rows[0].state;
    },
    async items(orderId) {
      const { rows } = await db.query(
        "SELECT * FROM catalog.reservation_item WHERE order_id = $1 ORDER BY product_id",
        [orderId],
      );
      return rows.map((r): ReservedItem => ({
        productId: r.product_id,
        name: r.product_name,
        quantity: r.quantity,
        priceMinor: Number(r.price_minor),
        currency: r.currency,
      }));
    },
    async takeStock(productId, quantity) {
      const { rows } = await db.query(
        `UPDATE catalog.product SET available = available - $2, updated_at = now()
          WHERE id = $1 AND status = 'ACTIVE' AND available >= $2
          RETURNING id, name, price_minor, currency`,
        [productId, quantity],
      );
      const row = rows[0];
      return row && { productId: row.id, name: row.name, priceMinor: Number(row.price_minor), currency: row.currency };
    },
    async isSellable(productId) {
      const result = await db.query("SELECT 1 FROM catalog.product WHERE id = $1 AND status = 'ACTIVE'", [productId]);
      return result.rowCount === 1;
    },
    async addItem(orderId, item) {
      await db.query(
        `INSERT INTO catalog.reservation_item (order_id, product_id, product_name, quantity, price_minor, currency)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.productId, item.name, item.quantity, item.priceMinor, item.currency],
      );
    },
    async markReleased(orderId) {
      const result = await db.query(
        `UPDATE catalog.reservation SET state = 'RELEASED', updated_at = now()
          WHERE order_id = $1 AND state = 'RESERVED'`,
        [orderId],
      );
      return result.rowCount === 1;
    },
    async returnStock(productId, quantity) {
      await db.query(
        "UPDATE catalog.product SET available = available + $2, updated_at = now() WHERE id = $1",
        [productId, quantity],
      );
    },
  };
}

export function pgReservationStore(pool: Pool): ReservationStore {
  return { transaction: (work) => transaction(pool, (client) => work(reservationTx(client))) };
}
