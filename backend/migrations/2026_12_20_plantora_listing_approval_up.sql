BEGIN;

ALTER TABLE marketplace_listings
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'approved';

ALTER TABLE marketplace_listings
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE marketplace_listings
    ADD COLUMN IF NOT EXISTS care_instructions TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_marketplace_listings_approval_status'
    ) THEN
        ALTER TABLE marketplace_listings
            ADD CONSTRAINT ck_marketplace_listings_approval_status
            CHECK (approval_status IN ('pending', 'approved', 'rejected'));
    END IF;
END
$$;

COMMIT;
