
BEGIN;

-- Drop audit columns if they exist. This is idempotent and safe to run multiple times.
ALTER TABLE IF EXISTS "public_users"."users"
  DROP COLUMN IF EXISTS created_by,
  DROP COLUMN IF EXISTS updated_by;

-- Remove index related to updated_by if it exists
DROP INDEX IF EXISTS idx_users_updated_by;

COMMIT;
