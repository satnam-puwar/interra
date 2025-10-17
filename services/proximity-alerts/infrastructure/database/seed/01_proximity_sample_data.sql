-- Sample test data for proximity alerts testing
-- This script creates sample incidents for testing the Static Incident Perimeter Check

-- Insert sample incidents
INSERT INTO proximity.incidents (
    incident_id,
    tenant_id,
    name,
    location,
    radius_meters,
    status,
    incident_creation_timestamp,
    created_at,
    updated_at
) VALUES 
(
    '550e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440000',
    'Times Square Incident',
    'POINT(-73.9851 40.7589)',
    1000, -- 1km radius
    'active',
    NOW(),
    NOW(),
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440002', 
    '550e8400-e29b-41d4-a716-446655440000',
    'Central Park Incident',
    'POINT(-73.9654 40.7829)',
    500, -- 500m radius
    'active',
    NOW(),
    NOW(),
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440003',
    '550e8400-e29b-41d4-a716-446655440000',
    'Brooklyn Bridge Incident', 
    'POINT(-73.9969 40.7061)',
    800, -- 800m radius
    'active',
    NOW(),
    NOW(),
    NOW()
)
ON CONFLICT (incident_id) DO NOTHING;

-- Insert sample locations of interest
INSERT INTO proximity.locations_of_interest (
    loi_id,
    user_id,
    name,
    location,
    radius_meters,
    created_at,
    updated_at
) VALUES
(
    '550e8400-e29b-41d4-a716-446655440010',
    '550e8400-e29b-41d4-a716-446655440011', 
    'Times Square Landmark',
    'POINT(-73.9851 40.7589)',
    200,
    NOW(),
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440012',
    '550e8400-e29b-41d4-a716-446655440013',
    'Central Park Entrance',
    'POINT(-73.9654 40.7829)', 
    150,
    NOW(),
    NOW()
)
ON CONFLICT (loi_id) DO NOTHING;

-- Verify data was inserted
SELECT 
    incident_id,
    name,
    ST_AsText(location) as coordinates,
    radius_meters,
    status
FROM proximity.incidents 
WHERE status = 'active'
ORDER BY created_at DESC;

SELECT 
    loi_id,
    name,
    ST_AsText(location) as coordinates,
    radius_meters
FROM proximity.locations_of_interest
ORDER BY created_at DESC;