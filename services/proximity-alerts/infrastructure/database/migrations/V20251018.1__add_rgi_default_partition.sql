-- Add DEFAULT partition for reverse_geofence_index to prevent data loss
-- This partition will capture any inserts outside the defined partition ranges

CREATE TABLE IF NOT EXISTS proximity.rgi_default 
PARTITION OF proximity.reverse_geofence_index DEFAULT;

-- Add comment for documentation
COMMENT ON TABLE proximity.rgi_default IS 
'DEFAULT partition for reverse_geofence_index. Captures overflow data outside defined partition ranges. 
Data in this partition should be monitored and moved to appropriate monthly partitions.';
