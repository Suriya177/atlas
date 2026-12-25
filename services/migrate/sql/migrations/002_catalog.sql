CREATE TABLE catalog.product (
  id           uuid PRIMARY KEY,
  sku          text NOT NULL UNIQUE,
  name         text NOT NULL,
  category     text NOT NULL,
  price_minor  bigint NOT NULL CHECK (price_minor >= 0),
  currency     char(3) NOT NULL,
  available    int NOT NULL CHECK (available >= 0),
  status       text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_category_idx ON catalog.product (category, id) WHERE status = 'ACTIVE';

CREATE TABLE catalog.reservation (
  order_id    uuid PRIMARY KEY,
  state       text NOT NULL CHECK (state IN ('RESERVED', 'RELEASED')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE catalog.reservation_item (
  order_id      uuid NOT NULL REFERENCES catalog.reservation,
  product_id    uuid NOT NULL REFERENCES catalog.product,
  product_name  text NOT NULL,
  quantity      int NOT NULL CHECK (quantity > 0),
  price_minor   bigint NOT NULL,
  currency      char(3) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

GRANT USAGE ON SCHEMA catalog TO atlas_catalog;
GRANT SELECT, INSERT, UPDATE ON catalog.product, catalog.reservation, catalog.reservation_item TO atlas_catalog;
