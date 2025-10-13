-- Seed data for Proximity Notification Service
-- This file contains sample data for testing the proximity notification system
-- including incidents, locations of interest, and reverse geofence index entries

-- ============================================================================
-- SAMPLE INCIDENTS
-- ============================================================================

-- Insert sample incidents for testing proximity notifications
INSERT INTO proximity.incidents (
    incident_id,
    tenant_id,
    name,
    description,
    location,
    radius_meters,
    status,
    incident_creation_timestamp,
    ended_at,
    metadata
) VALUES 
    -- Active incidents
    (
        '550e8400-e29b-41d4-a716-446655440001',
        '550e8400-e29b-41d4-a716-446655440000',
        'Fire at Times Square',
        'Structure fire reported at Times Square location. Emergency services responding.',
        ST_GeogFromText('POINT(-73.9855 40.7580)'),
        1000,
        'active',
        NOW() - INTERVAL '2 hours',
        NULL,
        '{"source": "seed-data", "severity": "high", "category": "fire", "test": true}'::jsonb
    ),
    (
        '550e8400-e29b-41d4-a716-446655440002',
        '550e8400-e29b-41d4-a716-446655440000',
        'Gas Leak Near Central Park',
        'Gas leak detected near Central Park entrance. Evacuation in progress.',
        ST_GeogFromText('POINT(-73.9851 40.7589)'),
        800,
        'active',
        NOW() - INTERVAL '1 hour',
        NULL,
        '{"source": "seed-data", "severity": "critical", "category": "gas", "test": true}'::jsonb
    ),
    (
        '550e8400-e29b-41d4-a716-446655440003',
        '550e8400-e29b-41d4-a716-446655440000',
        'Traffic Accident at Brooklyn Bridge',
        'Multi-vehicle accident on Brooklyn Bridge approach. Traffic delays expected.',
        ST_GeogFromText('POINT(-73.9969 40.7061)'),
        500,
        'active',
        NOW() - INTERVAL '30 minutes',
        NULL,
        '{"source": "seed-data", "severity": "medium", "category": "traffic", "test": true}'::jsonb
    ),
    (
        '550e8400-e29b-41d4-a716-446655440004',
        '550e8400-e29b-41d4-a716-446655440000',
        'Security Alert at Wall Street',
        'Security incident reported in financial district. Police investigation ongoing.',
        ST_GeogFromText('POINT(-74.0113 40.7074)'),
        1200,
        'active',
        NOW() - INTERVAL '45 minutes',
        NULL,
        '{"source": "seed-data", "severity": "high", "category": "security", "test": true}'::jsonb
    ),
    (
        '550e8400-e29b-41d4-a716-446655440005',
        '550e8400-e29b-41d4-a716-446655440000',
        'Water Main Break in Midtown',
        'Water main break causing street flooding. Avoid the area.',
        ST_GeogFromText('POINT(-73.9934 40.7505)'),
        600,
        'active',
        NOW() - INTERVAL '15 minutes',
        NULL,
        '{"source": "seed-data", "severity": "medium", "category": "infrastructure", "test": true}'::jsonb
    ),
    -- Resolved incident for testing
    (
        '550e8400-e29b-41d4-a716-446655440006',
        '550e8400-e29b-41d4-a716-446655440000',
        'Resolved Power Outage',
        'Power outage in downtown area. Service restored.',
        ST_GeogFromText('POINT(-74.0060 40.7128)'),
        800,
        'resolved',
        NOW() - INTERVAL '4 hours',
        NOW() - INTERVAL '2 hours',
        '{"source": "seed-data", "severity": "medium", "category": "power", "test": true}'::jsonb
    )
ON CONFLICT (incident_id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    location = EXCLUDED.location,
    radius_meters = EXCLUDED.radius_meters,
    status = EXCLUDED.status,
    ended_at = EXCLUDED.ended_at,
    updated_at = NOW();

-- ============================================================================
-- SAMPLE LOCATIONS OF INTEREST (LOI)
-- ============================================================================

-- Insert sample locations of interest for testing proximity notifications
INSERT INTO proximity.locations_of_interest (
    loi_id,
    user_id,
    location,
    name,
    radius_meters,
    enabled,
    notification_methods
) VALUES 
    -- User 1: Business professional with multiple LOIs
    (
        '650e8400-e29b-41d4-a716-446655440001',
        '750e8400-e29b-41d4-a716-446655440001',
        ST_GeogFromText('POINT(-73.9855 40.7580)'),
        'Times Square Office',
        500,
        true,
        ARRAY['push', 'email']::TEXT[]
    ),
    (
        '650e8400-e29b-41d4-a716-446655440002',
        '750e8400-e29b-41d4-a716-446655440001',
        ST_GeogFromText('POINT(-73.9851 40.7589)'),
        'Central Park Apartment',
        300,
        true,
        ARRAY['push']::TEXT[]
    ),
    (
        '650e8400-e29b-41d4-a716-446655440003',
        '750e8400-e29b-41d4-a716-446655440001',
        ST_GeogFromText('POINT(-73.9934 40.7505)'),
        'Midtown Gym',
        200,
        true,
        ARRAY['push', 'sms']::TEXT[]
    ),

    -- User 2: Brooklyn resident
    (
        '650e8400-e29b-41d4-a716-446655440004',
        '750e8400-e29b-41d4-a716-446655440002',
        ST_GeogFromText('POINT(-73.9969 40.7061)'),
        'Brooklyn Home',
        400,
        true,
        ARRAY['push', 'sms']::TEXT[]
    ),
    (
        '650e8400-e29b-41d4-a716-446655440005',
        '750e8400-e29b-41d4-a716-446655440002',
        ST_GeogFromText('POINT(-73.9855 40.7580)'),
        'Manhattan Office',
        600,
        true,
        ARRAY['push', 'email']::TEXT[]
    ),

    -- User 3: Wall Street professional
    (
        '650e8400-e29b-41d4-a716-446655440006',
        '750e8400-e29b-41d4-a716-446655440003',
        ST_GeogFromText('POINT(-74.0113 40.7074)'),
        'Wall Street Office',
        600,
        true,
        ARRAY['push', 'email']::TEXT[]
    ),
    (
        '650e8400-e29b-41d4-a716-446655440007',
        '750e8400-e29b-41d4-a716-446655440003',
        ST_GeogFromText('POINT(-73.9851 40.7589)'),
        'Central Park Residence',
        350,
        true,
        ARRAY['push']::TEXT[]
    ),

    -- User 4: Disabled LOI for testing
    (
        '650e8400-e29b-41d4-a716-446655440008',
        '750e8400-e29b-41d4-a716-446655440004',
        ST_GeogFromText('POINT(-73.9934 40.7505)'),
        'Disabled Test Location',
        200,
        false,
        ARRAY['push']::TEXT[]
    ),

    -- User 5: Multiple notification methods
    (
        '650e8400-e29b-41d4-a716-446655440009',
        '750e8400-e29b-41d4-a716-446655440005',
        ST_GeogFromText('POINT(-74.0060 40.7128)'),
        'Downtown Office',
        800,
        true,
        ARRAY['push', 'email', 'sms']::TEXT[]
    )
ON CONFLICT (loi_id) DO UPDATE SET
    location = EXCLUDED.location,
    name = EXCLUDED.name,
    radius_meters = EXCLUDED.radius_meters,
    enabled = EXCLUDED.enabled,
    notification_methods = EXCLUDED.notification_methods,
    updated_at = NOW();

-- ============================================================================
-- REVERSE GEOFENCE INDEX (RGI) ENTRIES
-- ============================================================================

-- Insert reverse geofence index entries for proximity matching
-- These precomputed relationships enable fast LOI-incident lookups

-- Times Square incident relationships
INSERT INTO proximity.reverse_geofence_index (
    incident_id,
    loi_id,
    user_id,
    incident_creation_timestamp,
    distance_meters
) VALUES 
    -- Times Square Fire (incident 1) affects nearby LOIs
    (
        '550e8400-e29b-41d4-a716-446655440001',
        '650e8400-e29b-41d4-a716-446655440001',
        '750e8400-e29b-41d4-a716-446655440001',
        NOW() - INTERVAL '2 hours',
        0
    ),
    (
        '550e8400-e29b-41d4-a716-446655440001',
        '650e8400-e29b-41d4-a716-446655440002',
        '750e8400-e29b-41d4-a716-446655440001',
        NOW() - INTERVAL '2 hours',
        106
    ),
    (
        '550e8400-e29b-41d4-a716-446655440001',
        '650e8400-e29b-41d4-a716-446655440005',
        '750e8400-e29b-41d4-a716-446655440002',
        NOW() - INTERVAL '2 hours',
        0
    ),

    -- Central Park Gas Leak (incident 2) affects nearby LOIs
    (
        '550e8400-e29b-41d4-a716-446655440002',
        '650e8400-e29b-41d4-a716-446655440001',
        '750e8400-e29b-41d4-a716-446655440001',
        NOW() - INTERVAL '1 hour',
        106
    ),
    (
        '550e8400-e29b-41d4-a716-446655440002',
        '650e8400-e29b-41d4-a716-446655440002',
        '750e8400-e29b-41d4-a716-446655440001',
        NOW() - INTERVAL '1 hour',
        0
    ),
    (
        '550e8400-e29b-41d4-a716-446655440002',
        '650e8400-e29b-41d4-a716-446655440007',
        '750e8400-e29b-41d4-a716-446655440003',
        NOW() - INTERVAL '1 hour',
        0
    ),

    -- Brooklyn Bridge Accident (incident 3) affects Brooklyn LOI
    (
        '550e8400-e29b-41d4-a716-446655440003',
        '650e8400-e29b-41d4-a716-446655440004',
        '750e8400-e29b-41d4-a716-446655440002',
        NOW() - INTERVAL '30 minutes',
        0
    ),

    -- Wall Street Security Alert (incident 4) affects Wall Street LOI
    (
        '550e8400-e29b-41d4-a716-446655440004',
        '650e8400-e29b-41d4-a716-446655440006',
        '750e8400-e29b-41d4-a716-446655440003',
        NOW() - INTERVAL '45 minutes',
        0
    ),

    -- Midtown Water Main Break (incident 5) affects Midtown LOIs
    (
        '550e8400-e29b-41d4-a716-446655440005',
        '650e8400-e29b-41d4-a716-446655440003',
        '750e8400-e29b-41d4-a716-446655440001',
        NOW() - INTERVAL '15 minutes',
        0
    ),
    (
        '550e8400-e29b-41d4-a716-446655440005',
        '650e8400-e29b-41d4-a716-446655440009',
        '750e8400-e29b-41d4-a716-446655440005',
        NOW() - INTERVAL '15 minutes',
        150
    )
ON CONFLICT (incident_id, loi_id, user_id, incident_creation_timestamp) DO UPDATE SET
    distance_meters = EXCLUDED.distance_meters;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Display summary of seeded data
DO $$
DECLARE
    incident_count INTEGER;
    loi_count INTEGER;
    rgi_count INTEGER;
BEGIN
    -- Count incidents
    SELECT COUNT(*) INTO incident_count FROM proximity.incidents WHERE tenant_id = '550e8400-e29b-41d4-a716-446655440000';

    -- Count LOIs
    SELECT COUNT(*) INTO loi_count FROM proximity.locations_of_interest;

    -- Count RGI entries
    SELECT COUNT(*) INTO rgi_count FROM proximity.reverse_geofence_index;

    RAISE NOTICE 'Seed data summary:';
    RAISE NOTICE '- Incidents: %', incident_count;
    RAISE NOTICE '- Locations of Interest: %', loi_count;
    RAISE NOTICE '- Reverse Geofence Index entries: %', rgi_count;
END $$;

-- ============================================================================
-- TEST QUERIES FOR STATIC LOI ENTRY CHECK
-- ============================================================================

-- Query to test static LOI entry check functionality
-- This simulates what AF2 would run to check for LOI entries and find active incidents
CREATE OR REPLACE VIEW proximity.test_static_loi_check AS
SELECT 
    loi.loi_id,
    loi.user_id,
    loi.name as loi_name,
    ST_Y(loi.location::geometry) as loi_lat,
    ST_X(loi.location::geometry) as loi_lon,
    loi.radius_meters as loi_radius,
    loi.enabled,
    loi.notification_methods,
    COUNT(DISTINCT i.incident_id) as active_incidents_count,
    ARRAY_AGG(DISTINCT i.name) as incident_names,
    ARRAY_AGG(DISTINCT i.incident_id) as incident_ids
FROM proximity.locations_of_interest loi
LEFT JOIN proximity.reverse_geofence_index rgi ON loi.loi_id = rgi.loi_id
LEFT JOIN proximity.incidents i ON rgi.incident_id = i.incident_id 
    AND i.status = 'active' 
    AND (i.ended_at IS NULL OR i.ended_at > NOW())
WHERE loi.enabled = true
GROUP BY loi.loi_id, loi.user_id, loi.name, loi.location, loi.radius_meters, loi.enabled, loi.notification_methods
ORDER BY active_incidents_count DESC, loi.name;

-- Display test results
SELECT 
    loi_name,
    user_id,
    active_incidents_count,
    incident_names,
    notification_methods
FROM proximity.test_static_loi_check
ORDER BY active_incidents_count DESC;
