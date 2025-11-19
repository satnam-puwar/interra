-- V3__remove_configurable_fields.sql
-- Migration: Remove configurable integration type and related fields

-- Drop configurable-specific columns
ALTER TABLE etl.integration_profiles 
  DROP COLUMN IF EXISTS connection_settings,
  DROP COLUMN IF EXISTS trigger_interval_seconds,
  DROP COLUMN IF EXISTS trigger_cron_schedule;

-- Update type column to only allow cloud_pull
-- Note: If there are any configurable profiles in production, they should be migrated or deleted first
DELETE FROM etl.integration_profiles WHERE type = 'configurable';

-- Add comment explaining the simplified model
COMMENT ON TABLE etl.integration_profiles IS 
  'Integration profiles for cloud pull operations. Only cloud_pull type is supported. Scheduling is handled via scheduleType and scheduleConfig fields.';
