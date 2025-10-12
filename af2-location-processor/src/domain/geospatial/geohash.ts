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
  const regions = new Set<string>();

  // Calculate approximate degrees for the radius
  const latDegrees = radiusMeters / 111320; // 1 degree latitude ≈ 111,320 meters
  const lonDegrees = radiusMeters / (111320 * Math.cos((centerLat * Math.PI) / 180));

  // Create a grid of points around the center
  const steps = 8; // Number of steps in each direction
  const latStep = (latDegrees * 2) / steps;
  const lonStep = (lonDegrees * 2) / steps;

  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      const lat = centerLat + i * latStep;
      const lon = centerLon + j * lonStep;

      // Check if this point is within the radius
      if (isWithinRadius(centerLat, centerLon, lat, lon, radiusMeters)) {
        const regionId = calculateRegionId(lat, lon, precision);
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
