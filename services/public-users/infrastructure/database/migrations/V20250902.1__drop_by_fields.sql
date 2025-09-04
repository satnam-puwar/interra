-- Migration: Drop created_by and updated_by audit user reference columns
-- Context: Only the users table in this service currently includes these columns.
-- Earlier migrations created the columns and seeded data; it's safe to drop them now.

ALTER TABLE "public_users"."users"
	DROP COLUMN IF EXISTS created_by,
	DROP COLUMN IF EXISTS updated_by;
