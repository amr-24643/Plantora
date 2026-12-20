# Plantora marketplace schema

The schema change is additive. Before applying it, create a PostgreSQL backup
and verify that it can be read with `pg_restore --list`.

Apply with:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f backend/migrations/2026_12_20_plantora_marketplace_up.sql
```

The application also creates the new tables on startup for a fresh database.
The down script intentionally does not drop tables: application code can be
rolled back while retaining all marketplace data, in keeping with the
no-database-deletion requirement.

Apply the additive listing-field migrations in order:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f backend/migrations/2026_12_20_plantora_listing_location_up.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f backend/migrations/2026_12_20_plantora_listing_approval_up.sql
```

The location is nullable, and existing listings receive an `approved` status
to preserve their current visibility. New seller submissions explicitly start
as `pending`. These migrations retain all existing records and images.
