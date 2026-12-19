-- Add colour selection support without deleting existing data.

CREATE TABLE IF NOT EXISTS product_variants (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    colour_name VARCHAR(50) NOT NULL,
    colour_hex VARCHAR(7) NOT NULL DEFAULT '#808080',
    stock_quantity INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_product_variants_id
ON product_variants(id);

CREATE INDEX IF NOT EXISTS ix_product_variants_product_id
ON product_variants(product_id);

-- Store multiple images, optionally associated with a colour.
CREATE TABLE IF NOT EXISTS product_images (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE,
    image_url VARCHAR(1000) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_product_images_id
ON product_images(id);

CREATE INDEX IF NOT EXISTS ix_product_images_product_id
ON product_images(product_id);

-- Existing cart and order rows keep variant_id as NULL.
ALTER TABLE cart_items
ADD COLUMN IF NOT EXISTS variant_id INTEGER
REFERENCES product_variants(id);

ALTER TABLE order_items
ADD COLUMN IF NOT EXISTS variant_id INTEGER
REFERENCES product_variants(id);

-- Replace the old one-product-per-cart restriction.
ALTER TABLE cart_items
DROP CONSTRAINT IF EXISTS unique_cart_product;

-- Treat NULL as 0 so legacy products remain unique too.
CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_product_variant
ON cart_items (cart_id, product_id, (COALESCE(variant_id, 0)));
