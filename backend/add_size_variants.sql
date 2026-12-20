-- Add size-aware SKUs while preserving all existing product, cart, and order rows.
BEGIN;

ALTER TABLE product_variants
    ADD COLUMN IF NOT EXISTS size_name VARCHAR(50);

ALTER TABLE product_variants
    ALTER COLUMN colour_name DROP NOT NULL,
    ALTER COLUMN colour_hex DROP NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_product_variant_has_valid_option'
          AND conrelid = 'product_variants'::regclass
    ) THEN
        ALTER TABLE product_variants
            ADD CONSTRAINT ck_product_variant_has_valid_option
            CHECK (
                ((colour_name IS NULL) = (colour_hex IS NULL))
                AND (colour_name IS NOT NULL OR size_name IS NOT NULL)
            );
    END IF;
END
$$;

COMMIT;
