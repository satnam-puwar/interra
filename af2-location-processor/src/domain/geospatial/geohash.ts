/**
 * Calculate geohash regions that intersect with a given radius
 * @param centerLat Center latitude
 * @param centerLon Center longitude
 * @param radiusMeters Radius in meters
 * @param precision Geohash precision (default: 5)
 * @returns Array of geohash region IDs
 */
export function regionsForRadius(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
  precision: number = 5,
): string[] {
  // Validate inputs and fail early for invalid values
  if (!Number.isFinite(centerLat) || centerLat < -90 || centerLat > 90) {
    throw new Error(`Invalid centerLat: ${centerLat}. Must be finite and in range [-90, 90]`);
  }
  
  if (!Number.isFinite(centerLon) || centerLon < -180 || centerLon > 180) {
    throw new Error(`Invalid centerLon: ${centerLon}. Must be finite and in range [-180, 180]`);
  }
  
  if (!Number.isFinite(radiusMeters) || radiusMeters < 0) {
    throw new Error(`Invalid radiusMeters: ${radiusMeters}. Must be finite and >= 0`);
  }
  
  if (!Number.isFinite(precision) || precision < 1 || precision > 20) {
    throw new Error(`Invalid precision: ${precision}. Must be finite and in range [1, 20]`);
  }

  const regions = new Set<string>();

  // Always include the center region
  const centerRegionId = calculateRegionId(centerLat, centerLon, precision);
  regions.add(centerRegionId);

  // If radius is 0, just return the center region
  if (radiusMeters === 0) {
    return Array.from(regions);
  }

  // Calculate approximate degrees for the radius
  const latDegrees = radiusMeters / 111320; // 1 degree latitude ≈ 111,320 meters
  
  // Safe guard for longitude calculation near poles
  const cosCenterLat = Math.cos((centerLat * Math.PI) / 180);
  const clampedCos = Math.max(Math.abs(cosCenterLat), 1e-8); // Clamp to avoid division by zero
  
  let lonDegrees = radiusMeters / (111320 * clampedCos);
  
  // Check if result is finite
  if (!Number.isFinite(lonDegrees)) {
    throw new Error(`Failed to calculate lonDegrees: result is not finite`);
  }
  
  // If the clamped result would imply covering the full longitude range, set to 180
  if (lonDegrees >= 180) {
    lonDegrees = 180;
  }

  // Create a grid of points around the center
  const steps = 8; // Number of steps in each direction
  const latStep = (latDegrees * 2) / steps;
  const lonStep = (lonDegrees * 2) / steps;
  
  // Validate intermediate calculations
  if (!Number.isFinite(latStep) || !Number.isFinite(lonStep)) {
    throw new Error(`Failed to calculate grid steps: latStep=${latStep}, lonStep=${lonStep}`);
  }

  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      let lat = centerLat + i * latStep;
      let lon = centerLon + j * lonStep;

      // Clamp latitude to valid range [-90, 90]
      lat = Math.max(-90, Math.min(90, lat));
      
      // Normalize longitude to handle International Date Line
      const normalizedLon = normalizeLongitude(lon);

      // Check if this point is within the radius
      if (isWithinRadius(centerLat, centerLon, lat, normalizedLon, radiusMeters)) {
        const regionId = calculateRegionId(lat, normalizedLon, precision);
        regions.add(regionId);
      }
    }
  }

  return Array.from(regions);
}

/**
 * Calculate a simple geohash for a given location
 * @param lat Latitude
 * @param lon Longitude
 * @param precision Precision level (default: 5)
 * @returns Geohash string
 */
export function calculateRegionId(lat: number, lon: number, precision: number = 5): string {
  // Validate inputs
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error(`Invalid lat: ${lat}. Must be finite and in range [-90, 90]`);
  }
  
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error(`Invalid lon: ${lon}. Must be finite and in range [-180, 180]`);
  }
  
  if (!Number.isFinite(precision) || precision < 1 || precision > 20) {
    throw new Error(`Invalid precision: ${precision}. Must be finite and in range [1, 20]`);
  }

  const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
  let geohash = '';
  let bit = 0;
  let ch = 0;
  let even = true;
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;

  while (geohash.length < precision) {
    if (even) {
      const lonMid = (lonMin + lonMax) / 2;
      if (lon >= lonMid) {
        ch = (ch << 1) | 1;
        lonMin = lonMid;
      } else {
        ch = ch << 1;
        lonMax = lonMid;
      }
    } else {
      const latMid = (latMin + latMax) / 2;
      if (lat >= latMid) {
        ch = (ch << 1) | 1;
        latMin = latMid;
      } else {
        ch = ch << 1;
        latMax = latMid;
      }
    }

    even = !even;
    bit += 1;

    if (bit === 5) {
      geohash += base32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
}

/**
 * Normalize longitude to handle International Date Line wrapping
 * @param lon Longitude value
 * @returns Normalized longitude in range [-180, 180]
 */
function normalizeLongitude(lon: number): number {
  if (!Number.isFinite(lon)) {
    throw new Error(`Invalid longitude: ${lon}. Must be finite`);
  }
  
  // Normalize to [-180, 180] range using modulo-based wrap
  // This handles IDL crossing correctly
  return ((lon + 180) % 360 + 360) % 360 - 180;
}

/**
 * Check if a point is within a radius (helper function)
 */
function isWithinRadius(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  radiusMeters: number,
): boolean {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c;
  return distance <= radiusMeters;
}
