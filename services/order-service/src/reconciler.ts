import { loop, traceparent, type Logger, type Pool } from "@atlas/shared";
import { Gauge } from "prom-client";
import { orderEvent } from "./model.js";
import { settle, type Deps } from "./orders.js";
import { loadOrders } from "./pg-store.js";

const RETRY_AFTER = "2 minutes";
const CANCEL_AFTER_MS = 15 * 60_000;

/** Takes due orders and pushes their next attempt forward, so replicas do not overlap. */
async function claim(pool: Pool, condition: string) {
  const { rows } = await pool.query(
    `UPDATE orders."order" SET next_attempt_at = now() + interval '30 seconds'
      WHERE id IN (
        SELECT id FROM orders."order"
         WHERE ${condition} AND (next_attempt_at IS NULL OR next_attempt_at <= now())
         ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED)
      RETURNING *`,
  );
  return loadOrders(pool, rows);
}

export async function reconcileOnce(pool: Pool, deps: Deps, logger: Logger): Promise<void> {
  for (const order of await claim(pool, `status = 'PENDING' AND created_at < now() - interval '${RETRY_AFTER}'`)) {
    const trace = traceparent();
    if (Date.now() - order.createdAt.getTime() > CANCEL_AFTER_MS) {
      // release_needed makes the loop below free any stock that was reserved.
      await deps.store.transition(order.id, {
        from: "PENDING",
        to: "CANCELLED",
        releaseNeeded: true,
        event: orderEvent("order.cancelled", order, trace),
      });
      logger.warn({ orderId: order.id }, "cancelled unresolved order");
    } else {
      await settle(deps, order, trace);
    }
  }

  for (const order of await claim(pool, "release_needed")) {
    try {
      await deps.catalog.release(order.id, traceparent());
      await pool.query(`UPDATE orders."order" SET release_needed = false, updated_at = now() WHERE id = $1`, [order.id]);
    } catch (error) {
      logger.warn({ err: error, orderId: order.id }, "stock release will be retried");
    }
  }
}

export function startReconciler(pool: Pool, deps: Deps, logger: Logger, intervalMs: number) {
  new Gauge({
    name: "atlas_orders_pending_stuck",
    help: "Orders PENDING for more than 20 minutes",
    async collect() {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM orders."order" WHERE status = 'PENDING' AND created_at < now() - interval '20 minutes'`,
      );
      this.set(rows[0].n);
    },
  });

  const stopping = new AbortController();
  const running = loop(
    stopping.signal,
    intervalMs,
    async () => {
      await reconcileOnce(pool, deps, logger);
      return false;
    },
    (err) => logger.error({ err }, "reconciler failed"),
  );
  return async () => {
    stopping.abort();
    await running;
  };
}
