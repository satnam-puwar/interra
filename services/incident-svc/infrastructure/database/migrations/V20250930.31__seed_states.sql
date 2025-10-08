-- Seed California state

INSERT INTO lookup.states (
    fips_state,
    name,
    geom
) VALUES (
    '06',
    'California',
    ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-124.0,42.0],[-120.0,42.0],[-120.0,32.5],[-124.0,32.5],[-124.0,42.0]]]]}')
) ON CONFLICT (fips_state) DO NOTHING;
