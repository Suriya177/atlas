import type { Pool } from "@atlas/shared";
import type { DeliveryStore } from "./process.js";

export function pgDeliveryStore(pool: Pool): DeliveryStore {
  return {
    async claim(eventId, channel, userId) {
      // A failed delivery, or a claim older than 2 minutes, can be taken again.
      const claimed = await pool.query(
        `INSERT INTO notifications.delivery AS d (event_id, channel, user_id, state)
         VALUES ($1, $2, $3, 'CLAIMED')
         ON CONFLICT (event_id, channel) DO UPDATE SET state = 'CLAIMED', claimed_at = now()
           WHERE d.state = 'FAILED' OR (d.state = 'CLAIMED' AND d.claimed_at < now() - interval '2 minutes')`,
        [eventId, channel, userId],
      );
      if (claimed.rowCount === 1) return "claimed";
      const { rows } = await pool.query(
        "SELECT state FROM notifications.delivery WHERE event_id = $1 AND channel = $2",
        [eventId, channel],
      );
      return rows[0]?.state === "SENT" || rows[0]?.state === "SKIPPED" ? "done" : "busy";
    },
    async finish(eventId, channel, state) {
      await pool.query(
        `UPDATE notifications.delivery SET state = $3, sent_at = CASE WHEN $3 = 'SENT' THEN now() END
          WHERE event_id = $1 AND channel = $2`,
        [eventId, channel, state],
      );
    },
    async sentInLastDay(userId, channel) {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM notifications.delivery
          WHERE user_id = $1 AND channel = $2 AND sent_at > now() - interval '1 day'`,
        [userId, channel],
      );
      return rows[0].n;
    },
  };
}
