-- Non-destructive rollback policy:
-- Revert the application code to disable marketplace features. Keep these
-- additive tables in place so seller, wishlist, and fulfilment data is never
-- deleted. The application does not require the tables after code rollback.
BEGIN;
COMMIT;
