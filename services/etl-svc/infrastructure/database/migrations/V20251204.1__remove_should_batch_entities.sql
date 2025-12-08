-- ====================================================================
-- Remove should_batch_entities column from integration_profiles
-- ====================================================================
ALTER TABLE "etl"."integration_profiles" DROP COLUMN IF EXISTS should_batch_entities;
