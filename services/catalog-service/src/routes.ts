import {
  ApiError, decodeCursor, encodeCursor, Limiter, parse, requireAdmin, uuidv7, type Authenticate, type Pool,
} from "@atlas/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Cache } from "./cache.js";
import { release, reserve, type ReservationStore } from "./reservations.js";

const fields = {
  name: z.string().min(1).max(200),
  category: z.string().min(1).max(50),
  priceMinor: z.int().min(0),
  status: z.enum(["ACTIVE", "INACTIVE"]),
};
const newProduct = z.strictObject({
  ...fields,
  status: fields.status.default("ACTIVE"),
  sku: z.string().min(1).max(50),
  currency: z.string().regex(/^[A-Z]{3}$/),
  available: z.int().min(0),
});
const productPatch = z.strictObject({ ...fields, stockDelta: z.int() }).partial();
const listQuery = z.object({
  category: z.string().max(50).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const idParams = z.object({ id: z.uuid() });

const reservationBody = z.strictObject({
  orderId: z.uuid(),
  items: z.array(z.strictObject({ productId: z.uuid(), quantity: z.int().min(1).max(10) })).min(1).max(20),
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const view = (row: any) => ({
  id: row.id,
  sku: row.sku,
  name: row.name,
  category: row.category,
  priceMinor: Number(row.price_minor),
  currency: row.currency,
  available: row.available,
  status: row.status,
});

export interface CatalogDeps {
  writer: Pool;
  reader: Pool;
  cache: Cache;
  authenticate: Authenticate;
}

const detailKey = (id: string) => `catalog:product:${id}`;

export function publicRoutes(app: FastifyInstance, { writer, reader, cache, authenticate }: CatalogDeps) {
  // Protects the database when the cache is down or cold.
  const reads = new Limiter(50);

  app.get("/v1/products", async (request) => {
    const { category, cursor, limit } = parse(listQuery, request.query);
    const after = cursor ? parse(z.object({ id: z.uuid() }), decodeCursor(cursor)).id : null;

    return cache.read(`catalog:list:${category ?? ""}:${after ?? ""}:${limit}`, 60, () =>
      reads.run(async () => {
        const { rows } = await reader.query(
          `SELECT * FROM catalog.product
            WHERE status = 'ACTIVE' AND ($1::text IS NULL OR category = $1) AND ($2::uuid IS NULL OR id > $2)
            ORDER BY id LIMIT $3`,
          [category ?? null, after, limit + 1],
        );
        const items = rows.slice(0, limit).map(view);
        const nextCursor = rows.length > limit ? encodeCursor({ id: items.at(-1)!.id }) : null;
        return { items, nextCursor };
      }),
    );
  });

  app.get("/v1/products/:id", async (request) => {
    const { id } = parse(idParams, request.params);
    const product = await cache.read(detailKey(id), 300, () =>
      reads.run(async () => {
        const { rows } = await reader.query("SELECT * FROM catalog.product WHERE id = $1 AND status = 'ACTIVE'", [id]);
        return rows[0] ? view(rows[0]) : null;
      }),
    );
    if (!product) throw new ApiError(404, "not_found", "No such product");
    return product;
  });

  app.post("/v1/products", async (request, reply) => {
    await requireAdmin(authenticate, request);
    const p = parse(newProduct, request.body);
    const { rows } = await writer.query(
      `INSERT INTO catalog.product (id, sku, name, category, price_minor, currency, available, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (sku) DO NOTHING RETURNING *`,
      [uuidv7(), p.sku, p.name, p.category, p.priceMinor, p.currency, p.available, p.status],
    );
    if (!rows[0]) throw new ApiError(409, "sku_exists", "A product with this SKU already exists");
    return reply.code(201).send(view(rows[0]));
  });

  app.patch("/v1/products/:id", async (request) => {
    await requireAdmin(authenticate, request);
    const { id } = parse(idParams, request.params);
    const p = parse(productPatch, request.body);
    const { rows } = await writer.query(
      `UPDATE catalog.product SET
         name = COALESCE($2, name), category = COALESCE($3, category),
         price_minor = COALESCE($4, price_minor), status = COALESCE($5, status),
         available = available + $6, updated_at = now()
       WHERE id = $1 AND available + $6 >= 0 RETURNING *`,
      [id, p.name ?? null, p.category ?? null, p.priceMinor ?? null, p.status ?? null, p.stockDelta ?? 0],
    );
    if (!rows[0]) throw new ApiError(409, "not_updated", "No such product, or stock would become negative");
    await cache.delete(detailKey(id));
    return view(rows[0]);
  });
}

export function internalRoutes(
  app: FastifyInstance,
  store: ReservationStore,
  cache: Cache,
  authorize: (r: FastifyRequest) => Promise<void>,
) {
  app.post("/internal/reservations", async (request) => {
    await authorize(request);
    const { orderId, items } = parse(reservationBody, request.body);
    if (new Set(items.map((i) => i.productId)).size !== items.length) {
      throw new ApiError(422, "invalid_items", "Each product may appear once");
    }
    const reserved = await reserve(store, orderId, items);
    await Promise.all(reserved.map((i) => cache.delete(detailKey(i.productId))));
    return { orderId, currency: reserved[0]!.currency, items: reserved };
  });

  app.post("/internal/reservations/:id/release", async (request, reply) => {
    await authorize(request);
    const { id } = parse(idParams, request.params);
    const released = await release(store, id);
    await Promise.all(released.map((i) => cache.delete(detailKey(i.productId))));
    return reply.code(204).send();
  });
}
