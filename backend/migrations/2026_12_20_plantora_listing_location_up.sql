BEGIN;

ALTER TABLE marketplace_listings
    ADD COLUMN IF NOT EXISTS location VARCHAR(255);

COMMIT;
