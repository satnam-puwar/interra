-- V2__update_destination_to_destination_service.sql
-- Migration: Rename destination column to destination_service and update enum values

-- Rename the column
ALTER TABLE etl.integration_profiles 
  RENAME COLUMN destination TO destination_service;

-- Update enum values to new service names
-- Old values: incident, map_object, fire_hydrant, building_perimeter
-- New values: attachment, cad, incident

UPDATE etl.integration_profiles 
SET destination_service = CASE
  WHEN destination_service = 'incident' THEN 'incident'
  WHEN destination_service = 'map_object' THEN 'cad'
  WHEN destination_service = 'fire_hydrant' THEN 'cad'
  WHEN destination_service = 'building_perimeter' THEN 'cad'
  ELSE destination_service
END
WHERE destination_service IS NOT NULL;

-- Add comment to explain the purpose of the column
COMMENT ON COLUMN etl.integration_profiles.destination_service IS 
  'Target service to receive synced entities. Options: attachment, cad, incident';
