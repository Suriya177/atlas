import {
  ApiError, decodeCursor, encodeCursor, parse, requireAdmin, traceparent, type Authenticate, type Pool,
} from "@atlas/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { orderEvent, type Order } from "./model.js";
import { cancelOrder, placeOrder, type Deps } from "./orders.js";
import { loadOrders } from "./pg-store.js";

const text = z.string().trim().min(1).max(200);
const newOrder = z.strictObject({
  items: z
    .array(z.strictObject({ productId: z.uuid(), quantity: z.int().min(1).max(10) }))
    .min(1)
    .max(20)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "each product may appear once"),
  shippingAddress: z.strictObject({
    name: text,
    line1: text,
    line2: text.optional(),
    city: text,
    region: text.optional(),
    postalCode: text,
    country: z.string().regex(/^[A-Z]{2}$/),
  }),
});
const idParams = z.object({ id: z.uuid() });
const page = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const statusBody = z.strictObject({ status: z.enum(["SHIPPED", "DELIVERED"]) });

const view = (o: Order) => ({
  id: o.id,
  status: o.status,
  totalMinor: o.totalMinor,
  currency: o.currency,
  items: o.items,
  shippingAddress: o.shippingAddress,
  createdAt: o.createdAt.toISOString(),
});

export function orderRoutes(app: FastifyInstance, pool: Pool, deps: Deps, authenticate: Authenticate) {
  app.post("/v1/orders", async (request, reply) => {
    const user = await authenticate(request);
    const key = parse(z.string().min(1).max(128), request.headers["idempotency-key"], 400);
    const body = parse(newOrder, request.body);
    const { status, order } = await placeOrder(deps, user.sub, key, body, traceparent(request.headers.traceparent));
    return reply.code(status).header("location", `/v1/orders/${order.id}`).send(view(order));
  });

  app.get("/v1/orders", async (request) => {
    const user = await authenticate(request);
    const { cursor, limit } = parse(page, request.query);
    const after = cursor
      ? parse(z.object({ createdAt: z.iso.datetime(), id: z.uuid() }), decodeCursor(cursor))
      : undefined;
    const { rows } = await pool.query(
      `SELECT * FROM orders."order"
        WHERE user_id = $1 AND ($2::timestamptz IS NULL OR created_at < $2 OR (created_at = $2 AND id > $3))
        ORDER BY created_at DESC, id LIMIT $4`,
      [user.sub, after?.createdAt ?? null, after?.id ?? null, limit + 1],
    );
    const items = (await loadOrders(pool, rows.slice(0, limit))).map(view);
    const last = items.at(-1);
    return {
      items,
      nextCursor: rows.length > limit && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  });

  app.get("/v1/orders/:id", async (request) => {
    const user = await authenticate(request);
    const { id } = parse(idParams, request.params);
    // Another user's order is indistinguishable from a missing one.
    const order = await deps.store.find(id, user.sub);
    if (!order) throw new ApiError(404, "not_found", "No such order");
    return view(order);
  });

  app.post("/v1/orders/:id/cancel", async (request) => {
    const user = await authenticate(request);
    const { id } = parse(idParams, request.params);
    return view(await cancelOrder(deps.store, user.sub, id, traceparent(request.headers.traceparent)));
  });

  app.patch("/v1/orders/:id/status", async (request) => {
    await requireAdmin(authenticate, request);
    const { id } = parse(idParams, request.params);
    const { status } = parse(statusBody, request.body);
    const order = await deps.store.find(id);
    if (!order) throw new ApiError(404, "not_found", "No such order");

    const changed = await deps.store.transition(id, {
      from: status === "SHIPPED" ? "CONFIRMED" : "SHIPPED",
      to: status,
      event:
        status === "SHIPPED" ? orderEvent("order.shipped", order, traceparent(request.headers.traceparent)) : undefined,
    });
    if (!changed) throw new ApiError(409, "invalid_state", `The order cannot become ${status}`);
    return view((await deps.store.find(id))!);
  });
}
