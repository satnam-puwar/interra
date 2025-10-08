-- Seed California state
-- Note: The geometry will be created by unioning all county geometries
-- This should be run AFTER the counties seeder (V20250930.32) has been executed

INSERT INTO lookup.states (
    fips_state,
    name,
    geom
) VALUES (
    '06',
    'California',
    -- Create a simple placeholder geometry that will be updated after counties are loaded
    -- This ensures the state exists for the foreign key constraint
    ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-124.5,42.1],[-114.0,42.1],[-114.0,32.4],[-124.5,32.4],[-124.5,42.1]]]]}')
) ON CONFLICT (fips_state) DO NOTHING;
