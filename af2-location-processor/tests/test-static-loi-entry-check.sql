-- Static LOI Entry Check - Direct SQL Demonstration
-- This demonstrates the AF2 → PG → AF2 sequence using SQL queries

-- ============================================================================
-- STEP 1: AF2 → PG: Check if user entered a static LOI
-- ============================================================================

-- Query to check if a specific user has any enabled LOIs
-- This simulates AF2 checking if user entered any of their LOIs
SELECT 
    'STEP 1: AF2 → PG: Check if user entered any LOI' as step_description,
    loi_id,
    name as loi_name,
    ST_Y(location::geometry) as lat,
    ST_X(location::geometry) as lon,
    radius_meters,
    enabled,
    notification_methods
FROM proximity.locations_of_interest 
WHERE user_id = '750e8400-e29b-41d4-a716-446655440001' 
  AND enabled = true
ORDER BY name;

-- ============================================================================
-- STEP 2: AF2 → PG: Query reverse_geofence_index for active incidents
-- ============================================================================

-- Query to find active incidents for a specific LOI
-- This simulates AF2 querying the RGI to find active incidents
SELECT 
    'STEP 2: AF2 → PG: Query RGI for active incidents' as step_description,
    rgi.loi_id,
    loi.name as loi_name,
    rgi.incident_id,
    i.name as incident_name,
    rgi.distance_meters,
    i.status,
    i.description,
    ST_Y(i.location::geometry) as incident_lat,
    ST_X(i.location::geometry) as incident_lon,
    i.radius_meters as incident_radius
FROM proximity.reverse_geofence_index rgi
JOIN proximity.locations_of_interest loi ON rgi.loi_id = loi.loi_id
JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
WHERE rgi.loi_id = '650e8400-e29b-41d4-a716-446655440001'  -- Times Square Office LOI
  AND i.status = 'active' 
  AND (i.ended_at IS NULL OR i.ended_at > NOW())
ORDER BY rgi.distance_meters ASC;

-- ============================================================================
-- STEP 3: PG → AF2: Complete LOI Entry Check Query
-- ============================================================================

-- Complete query that simulates the full AF2 → PG → AF2 sequence
-- This is what AF2 would run to check for LOI entries and get active incidents
SELECT 
    'STEP 3: PG → AF2: Complete LOI Entry Check' as step_description,
    loi.loi_id,
    loi.user_id,
    loi.name as loi_name,
    ST_Y(loi.location::geometry) as loi_lat,
    ST_X(loi.location::geometry) as loi_lon,
    loi.radius_meters as loi_radius,
    loi.enabled,
    loi.notification_methods,
    COUNT(rgi.incident_id) as active_incidents_count,
    ARRAY_AGG(DISTINCT i.name) as incident_names,
    ARRAY_AGG(DISTINCT rgi.distance_meters) as distances_meters
FROM proximity.locations_of_interest loi
LEFT JOIN proximity.reverse_geofence_index rgi ON loi.loi_id = rgi.loi_id
LEFT JOIN proximity.incidents i ON rgi.incident_id = i.incident_id 
    AND i.status = 'active' 
    AND (i.ended_at IS NULL OR i.ended_at > NOW())
WHERE loi.enabled = true
GROUP BY loi.loi_id, loi.user_id, loi.name, loi.location, loi.radius_meters, loi.enabled, loi.notification_methods
ORDER BY active_incidents_count DESC, loi.name;

-- ============================================================================
-- SPECIFIC USER LOI ENTRY CHECK
-- ============================================================================

-- Check LOI entry for a specific user (User 1)
SELECT 
    'User 1 LOI Entry Check' as test_name,
    loi.loi_id,
    loi.name as loi_name,
    loi.enabled,
    loi.notification_methods,
    COUNT(rgi.incident_id) as active_incidents_count,
    ARRAY_AGG(DISTINCT i.name) as incident_names
FROM proximity.locations_of_interest loi
LEFT JOIN proximity.reverse_geofence_index rgi ON loi.loi_id = rgi.loi_id
LEFT JOIN proximity.incidents i ON rgi.incident_id = i.incident_id 
    AND i.status = 'active' 
    AND (i.ended_at IS NULL OR i.ended_at > NOW())
WHERE loi.user_id = '750e8400-e29b-41d4-a716-446655440001'
  AND loi.enabled = true
GROUP BY loi.loi_id, loi.name, loi.enabled, loi.notification_methods
ORDER BY active_incidents_count DESC;

-- ============================================================================
-- INCIDENT DETAILS FOR NOTIFICATION PROCESSING
-- ============================================================================

-- Detailed incident information for notification processing
-- This shows what AF2 would receive for notification decisions
SELECT 
    'Incident Details for Notifications' as purpose,
    loi.user_id,
    loi.name as loi_name,
    loi.notification_methods,
    i.incident_id,
    i.name as incident_name,
    i.description,
    i.status,
    rgi.distance_meters,
    ST_Y(i.location::geometry) as incident_lat,
    ST_X(i.location::geometry) as incident_lon,
    i.radius_meters as incident_radius,
    i.incident_creation_timestamp,
    CASE 
        WHEN rgi.distance_meters = 0 THEN 'At LOI location'
        WHEN rgi.distance_meters <= loi.radius_meters THEN 'Within LOI radius'
        ELSE 'Outside LOI radius'
    END as proximity_status
FROM proximity.locations_of_interest loi
JOIN proximity.reverse_geofence_index rgi ON loi.loi_id = rgi.loi_id
JOIN proximity.incidents i ON rgi.incident_id = i.incident_id
WHERE loi.enabled = true
  AND i.status = 'active' 
  AND (i.ended_at IS NULL OR i.ended_at > NOW())
ORDER BY loi.user_id, loi.name, rgi.distance_meters ASC;