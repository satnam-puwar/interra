-- Add control_date column to incident_metadata_wildfire table
ALTER TABLE "core"."incident_metadata_wildfire"
ADD COLUMN control_date TIMESTAMPTZ;

-- Create index for control_date for better query performance
CREATE INDEX idx_incident_metadata_wildfire_control_date
ON "core"."incident_metadata_wildfire" (control_date);
