import { z } from "zod";

export const eventSchema = z.object({
  event_id: z.uuid(),
  event_type: z.enum(["order.confirmed", "order.cancelled", "order.shipped"]),
  version: z.literal(1),
  occurred_at: z.string(),
  traceparent: z.string(),
  data: z.object({
    order_id: z.uuid(),
    user_id: z.uuid(),
    total_minor: z.number().int().nullable(),
    currency: z.string().nullable(),
  }),
});
export type OrderEvent = z.infer<typeof eventSchema>;

export type Channel = "email" | "sms";

export interface Contact {
  email: string | null;
  phone: string | null;
  emailEnabled: boolean;
  smsEnabled: boolean;
}

/**
 * "claimed": this worker must send. "done": already sent or skipped.
 * "busy": another worker holds a recent claim.
 */
export type Claim = "claimed" | "done" | "busy";

export interface DeliveryStore {
  claim(eventId: string, channel: Channel, userId: string): Promise<Claim>;
  finish(eventId: string, channel: Channel, state: "SENT" | "SKIPPED" | "FAILED"): Promise<void>;
  sentInLastDay(userId: string, channel: Channel): Promise<number>;
}

export interface Sender {
  email(to: string, subject: string, body: string): Promise<void>;
  sms(to: string, body: string): Promise<void>;
}

export interface Deps {
  deliveries: DeliveryStore;
  sender: Sender;
  getContact(userId: string, traceparent: string): Promise<Contact | undefined>;
  smsDailyLimit: number;
}

export function render(event: OrderEvent): { subject: string; body: string } {
  const { order_id, total_minor, currency } = event.data;
  const number = order_id.slice(-8).toUpperCase();
  const total =
    total_minor !== null && currency
      ? ` Total: ${new Intl.NumberFormat("en", { style: "currency", currency }).format(total_minor / 100)}.`
      : "";
  const what = {
    "order.confirmed": "is confirmed",
    "order.cancelled": "has been cancelled",
    "order.shipped": "is on its way",
  }[event.event_type];
  return { subject: `Order ${number} ${what}`, body: `Your Atlas order ${number} ${what}.${total}` };
}

/** Throws when the message must be received again. */
export async function processEvent(deps: Deps, event: OrderEvent): Promise<void> {
  const userId = event.data.user_id;
  const contact = await deps.getContact(userId, event.traceparent);
  if (!contact) return; // The account was deleted.

  const message = render(event);
  const { email, phone } = contact;
  if (contact.emailEnabled && email) {
    await deliver(deps, event, "email", () => deps.sender.email(email, message.subject, message.body));
  }
  if (contact.smsEnabled && phone) {
    const overLimit = (await deps.deliveries.sentInLastDay(userId, "sms")) >= deps.smsDailyLimit;
    await deliver(deps, event, "sms", overLimit ? undefined : () => deps.sender.sms(phone, message.body));
  }
}

/** Sends once per event and channel. No `send` records the channel as skipped. */
async function deliver(deps: Deps, event: OrderEvent, channel: Channel, send?: () => Promise<void>): Promise<void> {
  const claim = await deps.deliveries.claim(event.event_id, channel, event.data.user_id);
  if (claim === "done") return;
  if (claim === "busy") throw new Error("another worker is sending this message");
  if (!send) return deps.deliveries.finish(event.event_id, channel, "SKIPPED");
  try {
    await send();
  } catch (error) {
    await deps.deliveries.finish(event.event_id, channel, "FAILED");
    throw error;
  }
  await deps.deliveries.finish(event.event_id, channel, "SENT");
}
