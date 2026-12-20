BEGIN;

CREATE TABLE IF NOT EXISTS seller_profiles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,
    store_name VARCHAR(120) NOT NULL,
    description TEXT,
    location VARCHAR(255) NOT NULL,
    contact_email VARCHAR(150) NOT NULL,
    contact_phone VARCHAR(40),
    profile_image_url VARCHAR(1000),
    approval_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS marketplace_listings (
    product_id INTEGER PRIMARY KEY
        REFERENCES products(id) ON DELETE CASCADE,
    seller_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
    listing_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (listing_status IN ('active', 'inactive', 'hidden', 'rejected')),
    product_type VARCHAR(30) NOT NULL DEFAULT 'plant'
        CHECK (product_type IN ('plant', 'gardening_product')),
    plant_type VARCHAR(100),
    sunlight_requirements VARCHAR(255),
    watering_requirements VARCHAR(255),
    suitable_location VARCHAR(255),
    care_difficulty VARCHAR(50),
    plant_size VARCHAR(100),
    botanical_name VARCHAR(150),
    material VARCHAR(150),
    usage VARCHAR(255),
    original_price DOUBLE PRECISION
        CHECK (original_price IS NULL OR original_price > 0),
    delivery_available BOOLEAN NOT NULL DEFAULT TRUE,
    estimated_dispatch_days INTEGER NOT NULL DEFAULT 3
        CHECK (estimated_dispatch_days >= 0),
    delivery_charge DOUBLE PRECISION NOT NULL DEFAULT 0
        CHECK (delivery_charge >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_marketplace_listings_seller_id
    ON marketplace_listings (seller_id);

CREATE INDEX IF NOT EXISTS ix_marketplace_listings_status
    ON marketplace_listings (listing_status);

CREATE TABLE IF NOT EXISTS seller_order_items (
    order_item_id INTEGER PRIMARY KEY
        REFERENCES order_items(id) ON DELETE CASCADE,
    seller_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
    fulfillment_status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (
            fulfillment_status IN
            ('pending', 'processing', 'shipped', 'delivered', 'cancelled')
        ),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_seller_order_items_seller_id
    ON seller_order_items (seller_id);

CREATE TABLE IF NOT EXISTS wishlist_items (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_wishlist_items_user_product UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS ix_wishlist_items_user_id
    ON wishlist_items (user_id);

CREATE INDEX IF NOT EXISTS ix_wishlist_items_product_id
    ON wishlist_items (product_id);

CREATE TABLE IF NOT EXISTS user_account_status (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
