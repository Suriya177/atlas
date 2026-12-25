import { describe, expect, it, vi } from "vitest";
import { processEvent, type Deps, type DeliveryStore, type OrderEvent } from "../src/process.js";

const event: OrderEvent = {
  event_id: "0192f000-0000-7000-8000-0000000000e1",
  event_type: "order.confirmed",
  version: 1,
  occurred_at: "2026-01-01T00:00:00.000Z",
  traceparent: "trace",
  data: {
    order_id: "0192f000-0000-7000-8000-0000000000a1",
    user_id: "0192f000-0000-7000-8000-0000000000b1",
    total_minor: 4999,
    currency: "USD",
  },
};

function setup() {
  const states = new Map<string, string>();
  const deliveries: DeliveryStore = {
    async claim(eventId, channel) {
      const key = `${eventId}/${channel}`;
      const state = states.get(key);
      if (state === "SENT" || state === "SKIPPED") return "done";
      if (state === "CLAIMED") return "busy";
      states.set(key, "CLAIMED");
      return "claimed";
    },
    finish: async (eventId, channel, state) => void states.set(`${eventId}/${channel}`, state),
    sentInLastDay: async () => 0,
  };
  const sender = { email: vi.fn(async () => {}), sms: vi.fn(async () => {}) };
  const deps: Deps = {
    deliveries,
    sender,
    smsDailyLimit: 5,
    getContact: async () => ({
      email: "customer@example.com",
      phone: "+15555550100",
      emailEnabled: true,
      smsEnabled: false,
    }),
  };
  return { deps, sender };
}

describe("duplicate events", () => {
  it("sends once when the same event arrives twice", async () => {
    const { deps, sender } = setup();
    await processEvent(deps, event);
    await processEvent(deps, event);
    expect(sender.email).toHaveBeenCalledTimes(1);
    expect(sender.sms).not.toHaveBeenCalled();
  });

  it("can send again after a failed attempt", async () => {
    const { deps, sender } = setup();
    sender.email.mockRejectedValueOnce(new Error("provider down"));
    await expect(processEvent(deps, event)).rejects.toThrow("provider down");
    await processEvent(deps, event);
    expect(sender.email).toHaveBeenCalledTimes(2);
  });
});
