-- V3__update_integration_profile_types.sql: Update integration profile types

-- Remove old constraint and add new one with only configurable and incidents
ALTER TABLE etl.integration_profiles DROP CONSTRAINT IF EXISTS chk_integration_profile_type;
ALTER TABLE etl.integration_profiles ADD CONSTRAINT chk_integration_profile_type 
    CHECK (type IN ('configurable', 'incidents'));

-- Make credentials nullable since it's optional for incidents type
ALTER TABLE etl.integration_profiles ALTER COLUMN credentials DROP NOT NULL;
ALTER TABLE etl.integration_profiles ALTER COLUMN credentials SET DEFAULT '{}'::jsonb;
