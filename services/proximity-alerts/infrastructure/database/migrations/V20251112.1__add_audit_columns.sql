-- Add audit columns (created_by, updated_by) to all entity tables
-- Using a system actor UUID as default for existing rows

-- Add to incidents table
ALTER TABLE proximity.incidents
ADD COLUMN created_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
ADD COLUMN updated_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';

-- Add to locations_of_interest table
ALTER TABLE proximity.locations_of_interest
ADD COLUMN created_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
ADD COLUMN updated_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';

-- Add to reverse_geofence_index table
ALTER TABLE proximity.reverse_geofence_index
ADD COLUMN created_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
ADD COLUMN updated_by UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';

-- Note: Defaults are kept for backward compatibility
-- Application code should explicitly provide actor IDs for new inserts
