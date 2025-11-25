-- Rename destination_service to target_service
ALTER TABLE "etl"."integration_profiles" 
  RENAME COLUMN destination_service TO target_service;

-- Drop old index
DROP INDEX IF EXISTS "etl".idx_integration_profiles_destination;

-- Create new index with updated column name
CREATE INDEX idx_integration_profiles_target ON "etl"."integration_profiles" (target_service);

