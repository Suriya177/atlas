/** The outbox relay: publishes committed order events to SNS, at least once. */
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import {
  createInternalApp, createLogger, createPool, integer, listen, loop, onShutdown, required, transaction,
} from "@atlas/shared";
import { Counter, Gauge } from "prom-client";

const logger = createLogger("outbox-relay");
const pool = createPool();
const sns = new SNSClient({ requestHandler: { requestTimeout: 2000 }, maxAttempts: 2 });
const topic = required("ORDER_EVENTS_TOPIC_ARN");

const published = new Counter({ name: "atlas_outbox_published_total", help: "Events published" });
new Gauge({
  name: "atlas_outbox_oldest_age_seconds",
  help: "Age of the oldest unpublished event",
  async collect() {
    const { rows } = await pool.query(
      "SELECT COALESCE(extract(epoch FROM now() - min(created_at)), 0)::float AS age FROM orders.outbox WHERE published_at IS NULL",
    );
    this.set(rows[0].age);
  },
});

/** Locks a batch, publishes it, and marks what was accepted. Replicas skip locked rows. */
async function publishBatch(): Promise<boolean> {
  const { count, failure } = await transaction(pool, async (db) => {
    const { rows } = await db.query(
      `SELECT event_id, event_type, payload FROM orders.outbox
        WHERE published_at IS NULL ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED`,
    );
    const done: string[] = [];
    let failure: unknown;
    for (const row of rows) {
      try {
        await sns.send(
          new PublishCommand({
            TopicArn: topic,
            Message: JSON.stringify(row.payload),
            MessageAttributes: { event_type: { DataType: "String", StringValue: row.event_type } },
          }),
        );
        done.push(row.event_id);
      } catch (error) {
        failure = error;
        break;
      }
    }
    if (done.length > 0) {
      await db.query("UPDATE orders.outbox SET published_at = now() WHERE event_id = ANY($1)", [done]);
    }
    return { count: done.length, failure };
  });

  published.inc(count);
  if (failure) throw failure;
  return count > 0;
}

const stopping = new AbortController();
const running = loop(stopping.signal, integer("RELAY_IDLE_MS", 1000), publishBatch, (err) =>
  logger.error({ err }, "publishing failed; events remain in the outbox"),
);

const cleanup = setInterval(() => {
  pool
    .query("DELETE FROM orders.outbox WHERE published_at < now() - interval '7 days'")
    .catch((err) => logger.warn({ err }, "outbox cleanup failed"));
}, 3_600_000);

const internal = createInternalApp(logger, () => pool.query("SELECT 1"));
await listen(internal, "INTERNAL_PORT");
onShutdown(
  logger,
  [() => (stopping.abort(), clearInterval(cleanup), running), () => internal.close(), () => pool.end()],
  0,
);
