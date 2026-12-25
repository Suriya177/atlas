CREATE TABLE orders."order" (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL,
  idempotency_key   text NOT NULL,
  request_hash      text NOT NULL,
  status            text NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'SHIPPED', 'DELIVERED')),
  total_minor       bigint,
  currency          char(3),
  shipping_address  jsonb NOT NULL,
  release_needed    boolean NOT NULL DEFAULT false,
  next_attempt_at   timestamptz,
  -- Millisecond precision, so pagination cursors round-trip exactly.
  created_at        timestamptz(3) NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX order_idempotency_idx ON orders."order" (user_id, idempotency_key);
CREATE INDEX order_history_idx ON orders."order" (user_id, created_at DESC, id);
CREATE INDEX order_reconcile_idx ON orders."order" (created_at) WHERE status = 'PENDING' OR release_needed;

CREATE TABLE orders.item (
  order_id      uuid NOT NULL REFERENCES orders."order",
  product_id    uuid NOT NULL,
  product_name  text,
  quantity      int NOT NULL CHECK (quantity > 0),
  price_minor   bigint,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE orders.outbox (
  event_id      uuid PRIMARY KEY,
  event_type    text NOT NULL,
  payload       jsonb NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz
);
CREATE INDEX outbox_unpublished_idx ON orders.outbox (created_at) WHERE published_at IS NULL;

GRANT USAGE ON SCHEMA orders TO atlas_orders;
GRANT SELECT, INSERT, UPDATE ON orders."order", orders.item TO atlas_orders;
GRANT SELECT, INSERT, UPDATE, DELETE ON orders.outbox TO atlas_orders;
