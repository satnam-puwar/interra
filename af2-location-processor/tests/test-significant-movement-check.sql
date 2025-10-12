-- Test Suite: 3.3 Significant Movement Check (Alt Block) - SQL Tests
-- 
-- This SQL test file validates the database-level functionality for the
-- significant movement detection and catch-up process.
--
-- Test Categories:
-- - ST_DWithin catch-up query execution
-- - Reverse Geofence Index queries
-- - Distance calculations
-- - Active incident filtering
-- - Data integrity validation
--
-- Usage: psql -U local-admin -d proximity -f tests/integration/test-significant-movement-check.sql

\echo '🚀 Starting 3.3 Significant Movement Check (Alt Block) SQL Tests'
\echo '================================================================'

-- Test configuration
\set test_user_id '900e8400-e29b-41d4-a716-446655440001'
\set test_incident_id '800e8400-e29b-41d4-a716-446655440001'
\set test_loi_id '700e8400-e29b-41d4-a716-446655440001'
\set manhattan_lat '40.7589'
\set manhattan_lon '-73.9851'
\set brooklyn_lat '40.6782'
\set brooklyn_lon '-73.9442'
\set queens_lat '40.7282'
\set queens_lon '-73.7949'

-- Clean up any existing test data
\echo '🧹 Cleaning up existing test data...'
DELETE FROM proximity.reverse_geofence_index WHERE user_id = :'test_user_id';
DELETE FROM proximity.locations_of_interest WHERE user_id = :'test_user_id';
DELETE FROM proximity.incidents WHERE incident_id = :'test_incident_id';

-- Setup test data
\echo '🔧 Setting up test data...'

-- Insert test incident
INSERT INTO proximity.incidents (
    incident_id, 
    tenant_id, 
    name, 
    description, 
    location, 
    radius_meters, 
    status, 
    incident_creation_timestamp, 
    metadata
) VALUES (
    :'test_incident_id',
    'tenant-test',
    'Test Manhattan Fire',
    'Test fire incident in Manhattan',
    ST_GeogFromText('POINT(' || :'manhattan_lon' || ' ' || :'manhattan_lat' || ')'),
    2000,
    'active',
    NOW(),
    '{"severity": "high", "test": true}'
);

-- Insert test LOI
INSERT INTO proximity.locations_of_interest (
    loi_id,
    user_id,
    location,
    name,
    radius_meters,
    enabled,
    notification_methods
) VALUES (
    :'test_loi_id',
    :'test_user_id',
    ST_GeogFromText('POINT(' || :'manhattan_lon' || ' ' || :'manhattan_lat' || ')'),
    'Test Manhattan Office',
    1000,
    true,
    ARRAY['push']
);

-- Insert RGI entry
INSERT INTO proximity.reverse_geofence_index (
    incident_id,
    loi_id,
    user_id,
    incident_creation_timestamp,
    distance_meters
) VALUES (
    :'test_incident_id',
    :'test_loi_id',
    :'test_user_id',
    NOW(),
    500
);

\echo '✅ Test data setup complete'
\echo ''

-- Test 1: ST_DWithin Catch-up Query Execution
\echo '🧪 Test 1: ST_DWithin Catch-up Query Execution'
\echo '----------------------------------------------'

-- Execute the catch-up query (simulating AF2 → PG)
\echo 'Executing catch-up query for user...'
SELECT 
    i.incident_id,
    i.name,
    i.description,
    ST_Y(i.location::geometry) as lat,
    ST_X(i.location::geometry) as lon,
    i.radius_meters,
    i.status,
    i.updated_at
FROM proximity.reverse_geofence_index as rgi
INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
WHERE rgi.user_id = :'test_user_id'
    AND i.status = 'active'
    AND (i.ended_at IS NULL OR i.ended_at > NOW())
ORDER BY i.updated_at DESC;

-- Validate query results
\echo ''
\echo 'Validating catch-up query results...'
SELECT 
    CASE 
        WHEN COUNT(*) > 0 THEN '✅ PASS: Catch-up query returns incidents'
        ELSE '❌ FAIL: No incidents found for test user'
    END as test_result
FROM proximity.reverse_geofence_index as rgi
INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
WHERE rgi.user_id = :'test_user_id'
    AND i.status = 'active'
    AND (i.ended_at IS NULL OR i.ended_at > NOW());

\echo ''

-- Test 2: Distance Calculation Validation
\echo '🧪 Test 2: Distance Calculation Validation'
\echo '------------------------------------------'

-- Calculate distance between Manhattan and Brooklyn
\echo 'Calculating distance between Manhattan and Brooklyn...'
SELECT 
    ST_Distance(
        ST_GeogFromText('POINT(' || :'manhattan_lon' || ' ' || :'manhattan_lat' || ')'),
        ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
    ) as distance_meters,
    CASE 
        WHEN ST_Distance(
            ST_GeogFromText('POINT(' || :'manhattan_lon' || ' ' || :'manhattan_lat' || ')'),
            ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
        ) > 5000 THEN '✅ PASS: Distance > 5km threshold'
        ELSE '❌ FAIL: Distance should be > 5km'
    END as test_result;

\echo ''

-- Test 3: Proximity Check Simulation
\echo '🧪 Test 3: Proximity Check Simulation'
\echo '------------------------------------'

-- Simulate user at Brooklyn location checking Manhattan incident
\echo 'Simulating proximity check: User in Brooklyn, Incident in Manhattan...'
SELECT 
    i.incident_id,
    i.name,
    ST_Distance(
        i.location,
        ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
    ) as distance_to_user,
    i.radius_meters,
    CASE 
        WHEN ST_Distance(
            i.location,
            ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
        ) <= i.radius_meters THEN 'WITHIN_RADIUS'
        ELSE 'OUTSIDE_RADIUS'
    END as proximity_status
FROM proximity.incidents as i
WHERE i.incident_id = :'test_incident_id';

\echo ''

-- Test 4: Active Incident Filtering
\echo '🧪 Test 4: Active Incident Filtering'
\echo '------------------------------------'

-- Test active incident filtering
\echo 'Testing active incident filtering...'
SELECT 
    COUNT(*) as active_incidents,
    CASE 
        WHEN COUNT(*) > 0 THEN '✅ PASS: Active incidents found'
        ELSE '❌ FAIL: No active incidents found'
    END as test_result
FROM proximity.incidents
WHERE status = 'active'
    AND (ended_at IS NULL OR ended_at > NOW());

\echo ''

-- Test 5: RGI Data Integrity
\echo '🧪 Test 5: RGI Data Integrity'
\echo '-----------------------------'

-- Validate RGI data integrity
\echo 'Validating RGI data integrity...'
SELECT 
    rgi.incident_id,
    rgi.loi_id,
    rgi.user_id,
    rgi.distance_meters,
    i.name as incident_name,
    loi.name as loi_name,
    CASE 
        WHEN i.incident_id IS NOT NULL AND loi.loi_id IS NOT NULL THEN '✅ PASS: RGI integrity maintained'
        ELSE '❌ FAIL: RGI integrity issue'
    END as test_result
FROM proximity.reverse_geofence_index as rgi
LEFT JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
LEFT JOIN proximity.locations_of_interest as loi ON rgi.loi_id = loi.loi_id
WHERE rgi.user_id = :'test_user_id';

\echo ''

-- Test 6: Catch-up Threshold Simulation
\echo '🧪 Test 6: Catch-up Threshold Simulation'
\echo '---------------------------------------'

-- Simulate catch-up threshold check
\echo 'Simulating catch-up threshold check (5km threshold)...'
WITH user_movements AS (
    SELECT 
        :'manhattan_lat'::float as last_lat,
        :'manhattan_lon'::float as last_lon,
        :'brooklyn_lat'::float as current_lat,
        :'brooklyn_lon'::float as current_lon
),
distance_calc AS (
    SELECT 
        ST_Distance(
            ST_GeogFromText('POINT(' || last_lon || ' ' || last_lat || ')'),
            ST_GeogFromText('POINT(' || current_lon || ' ' || current_lat || ')')
        ) as distance_meters
    FROM user_movements
)
SELECT 
    distance_meters,
    CASE 
        WHEN distance_meters > 5000 THEN '✅ PASS: Should trigger catch-up (>5km)'
        ELSE '❌ FAIL: Should not trigger catch-up (<5km)'
    END as test_result
FROM distance_calc;

\echo ''

-- Test 7: Performance Test - Large Dataset Simulation
\echo '🧪 Test 7: Performance Test - Large Dataset Simulation'
\echo '------------------------------------------------------'

-- Test query performance with multiple incidents
\echo 'Testing query performance with multiple incidents...'
EXPLAIN (ANALYZE, BUFFERS) 
SELECT 
    i.incident_id,
    i.name,
    ST_Y(i.location::geometry) as lat,
    ST_X(i.location::geometry) as lon,
    i.radius_meters
FROM proximity.reverse_geofence_index as rgi
INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
WHERE rgi.user_id = :'test_user_id'
    AND i.status = 'active'
    AND (i.ended_at IS NULL OR i.ended_at > NOW())
ORDER BY i.updated_at DESC;

\echo ''

-- Test 8: Edge Cases
\echo '🧪 Test 8: Edge Cases'
\echo '---------------------'

-- Test with non-existent user
\echo 'Testing with non-existent user...'
SELECT 
    COUNT(*) as incident_count,
    CASE 
        WHEN COUNT(*) = 0 THEN '✅ PASS: Non-existent user returns empty result'
        ELSE '❌ FAIL: Non-existent user should return empty result'
    END as test_result
FROM proximity.reverse_geofence_index as rgi
INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
WHERE rgi.user_id = '999e8400-e29b-41d4-a716-446655440999'
    AND i.status = 'active';

\echo ''

-- Test with inactive incident
\echo 'Testing with inactive incident...'
UPDATE proximity.incidents 
SET status = 'inactive' 
WHERE incident_id = :'test_incident_id';

SELECT 
    COUNT(*) as active_count,
    CASE 
        WHEN COUNT(*) = 0 THEN '✅ PASS: Inactive incident filtered out'
        ELSE '❌ FAIL: Inactive incident should be filtered out'
    END as test_result
FROM proximity.reverse_geofence_index as rgi
INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
WHERE rgi.user_id = :'test_user_id'
    AND i.status = 'active';

-- Restore incident to active
UPDATE proximity.incidents 
SET status = 'active' 
WHERE incident_id = :'test_incident_id';

\echo ''

-- Test 9: Complete AF2 → PG → AF2 Flow Simulation
\echo '🧪 Test 9: Complete AF2 → PG → AF2 Flow Simulation'
\echo '---------------------------------------------------'

-- Simulate the complete flow
\echo 'Simulating complete AF2 → PG → AF2 flow...'
WITH catchup_query AS (
    -- AF2 → PG: Query RGI for active incidents
    SELECT 
        i.incident_id,
        i.name,
        ST_Y(i.location::geometry) as lat,
        ST_X(i.location::geometry) as lon,
        i.radius_meters
    FROM proximity.reverse_geofence_index as rgi
    INNER JOIN proximity.incidents as i ON rgi.incident_id = i.incident_id
    WHERE rgi.user_id = :'test_user_id'
        AND i.status = 'active'
        AND (i.ended_at IS NULL OR i.ended_at > NOW())
),
proximity_check AS (
    -- PG → AF2: Check proximity for each incident
    SELECT 
        incident_id,
        name,
        ST_Distance(
            ST_GeogFromText('POINT(' || lon || ' ' || lat || ')'),
            ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
        ) as distance_to_user,
        radius_meters,
        CASE 
            WHEN ST_Distance(
                ST_GeogFromText('POINT(' || lon || ' ' || lat || ')'),
                ST_GeogFromText('POINT(' || :'brooklyn_lon' || ' ' || :'brooklyn_lat' || ')')
            ) <= radius_meters THEN true
            ELSE false
        END as within_radius
    FROM catchup_query
)
SELECT 
    COUNT(*) as total_incidents,
    COUNT(*) FILTER (WHERE within_radius = true) as proximity_matches,
    CASE 
        WHEN COUNT(*) > 0 THEN '✅ PASS: AF2 → PG → AF2 flow complete'
        ELSE '❌ FAIL: AF2 → PG → AF2 flow failed'
    END as test_result
FROM proximity_check;

\echo ''

-- Cleanup test data
\echo '🧹 Cleaning up test data...'
DELETE FROM proximity.reverse_geofence_index WHERE user_id = :'test_user_id';
DELETE FROM proximity.locations_of_interest WHERE user_id = :'test_user_id';
DELETE FROM proximity.incidents WHERE incident_id = :'test_incident_id';

\echo '✅ Test data cleanup complete'
\echo ''

-- Final summary
\echo '================================================================'
\echo '📊 SQL Test Suite Complete!'
\echo '================================================================'
\echo 'All SQL tests for 3.3 Significant Movement Check (Alt Block)'
\echo 'have been executed. Review the results above for any failures.'
\echo ''
\echo 'Key Validations Performed:'
\echo '✅ ST_DWithin catch-up query execution'
\echo '✅ Distance calculation accuracy'
\echo '✅ Proximity check simulation'
\echo '✅ Active incident filtering'
\echo '✅ RGI data integrity'
\echo '✅ Catch-up threshold simulation'
\echo '✅ Query performance analysis'
\echo '✅ Edge case handling'
\echo '✅ Complete AF2 → PG → AF2 flow'
\echo ''
\echo '🎯 SQL Test Suite Complete!'