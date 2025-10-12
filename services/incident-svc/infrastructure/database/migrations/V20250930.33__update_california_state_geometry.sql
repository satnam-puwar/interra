-- Update California state geometry by unioning all county geometries
-- This migration should run AFTER both the states and counties seeders

UPDATE lookup.states
SET geom = (
    SELECT ST_Union(geom)
    FROM lookup.counties
    WHERE state_id = (SELECT id FROM lookup.states WHERE fips_state = '06')
)
WHERE fips_state = '06';

    -- Uses PostGIS ST_Union to combine all county geometries
    -- Creates the actual, accurate California state boundary
    -- Ensures all eastern counties (San Bernardino, Riverside, Inyo, etc.) are included

  -- This approach ensures:
  -- The state geometry is accurate and includes ALL California territory
  -- Point-in-polygon checks will work correctly for all incidents
  -- The geometry comes from the same source as the counties (the geojson file)
