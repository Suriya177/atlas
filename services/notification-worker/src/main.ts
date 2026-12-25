import {
  ChangeMessageVisibilityCommand, DeleteMessageCommand, ReceiveMessageCommand, SQSClient, type Message,
} from "@aws-sdk/client-sqs";
import {
  createInternalApp, createLogger, createPool, integer, listen, loop, onShutdown, required, retry,
  serviceHeaders,
} from "@atlas/shared";
import { Counter } from "prom-client";
import { pgDeliveryStore } from "./pg-deliveries.js";
import { eventSchema, processEvent, type Contact, type Deps } from "./process.js";
import { createSender } from "./senders.js";

const logger = createLogger("notification-worker");
const pool = createPool();
const sqs = new SQSClient({});
const QueueUrl = required("NOTIFICATIONS_QUEUE_URL");
const userUrl = required("USER_SERVICE_URL");
const tokenFile = required("USER_TOKEN_FILE");
const processed = new Counter({ name: "atlas_notifications_total", help: "Messages handled", labelNames: ["result"] });

const deps: Deps = {
  deliveries: pgDeliveryStore(pool),
  sender: createSender(),
  smsDailyLimit: integer("SMS_DAILY_LIMIT", 5),
  getContact: (userId, trace) =>
    retry(async () => {
      const response = await fetch(`${userUrl}/internal/users/${userId}/contact`, {
        headers: await serviceHeaders(tokenFile, trace),
        signal: AbortSignal.timeout(1000),
      });
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error(`user-service returned ${response.status}`);
      return (await response.json()) as Contact;
    }),
};

async function handle(message: Message): Promise<void> {
  try {
    // Raw delivery: the body is the event itself.
    const event = eventSchema.parse(JSON.parse(message.Body ?? ""));
    await processEvent(deps, event);
    await sqs.send(new DeleteMessageCommand({ QueueUrl, ReceiptHandle: message.ReceiptHandle }));
    processed.inc({ result: "ok" });
  } catch (error) {
    processed.inc({ result: "error" });
    // Left on the queue; after five receives SQS moves it to the dead-letter queue.
    logger.warn({ err: error, messageId: message.MessageId }, "message will be retried");
    const name = (error as Error).name;
    if (/Throttl|TooManyRequests|LimitExceeded/.test(name)) {
      // Back off instead of using up the receives during a provider slowdown.
      const receives = Number(message.Attributes?.ApproximateReceiveCount ?? 1);
      await sqs.send(
        new ChangeMessageVisibilityCommand({
          QueueUrl,
          ReceiptHandle: message.ReceiptHandle,
          VisibilityTimeout: Math.min(900, 60 * 2 ** receives),
        }),
      );
    }
  }
}

const stopping = new AbortController();

async function poll(): Promise<boolean> {
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({
      QueueUrl,
      MaxNumberOfMessages: integer("WORKER_BATCH_SIZE", 10),
      WaitTimeSeconds: 20,
      MessageSystemAttributeNames: ["ApproximateReceiveCount"],
    }),
    { abortSignal: stopping.signal },
  );
  await Promise.all(Messages.map(handle));
  return Messages.length > 0;
}

const running = loop(stopping.signal, 1000, poll, (err) => logger.error({ err }, "polling failed"));

const cleanup = setInterval(() => {
  pool
    .query("DELETE FROM notifications.delivery WHERE claimed_at < now() - interval '90 days'")
    .catch((err) => logger.warn({ err }, "delivery cleanup failed"));
}, 3_600_000);

const internal = createInternalApp(logger, () => pool.query("SELECT 1"));
await listen(internal, "INTERNAL_PORT");
onShutdown(
  logger,
  [() => (stopping.abort(), clearInterval(cleanup), running), () => internal.close(), () => pool.end()],
  0,
);
