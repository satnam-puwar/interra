-- Align locations_of_interest schema with repository/domain mapping
-- Add optional description and incident_creation_timestamp columns if missing

ALTER TABLE proximity.locations_of_interest
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS incident_creation_timestamp TIMESTAMPTZ NULL;

-- Comment columns for clarity
COMMENT ON COLUMN proximity.locations_of_interest.description IS 'Optional description for the LOI';
COMMENT ON COLUMN proximity.locations_of_interest.incident_creation_timestamp IS 'Latest incident timestamp associated with this LOI, if any';
