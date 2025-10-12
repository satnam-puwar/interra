import { v4 as uuidv4 } from 'uuid';

export function generateJobId(): string {
  return uuidv4();
}

export function calculateShardId(userId: string, totalShards: number): number {
  // Simple hash-based sharding
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    const char = userId.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash) % totalShards;
}

export function calculateRegionId(lat: number, lon: number, precision: number = 5): string {
  // Simple geohash implementation
  const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
  let geohash = '';
  let bits = 0;
  let even = true;
  let latMin = -90,
    latMax = 90;
  let lonMin = -180,
    lonMax = 180;

  while (geohash.length < precision) {
    if (even) {
      const lonMid = (lonMin + lonMax) / 2;
      if (lon >= lonMid) {
        bits = bits * 2 + 1;
        lonMin = lonMid;
      } else {
        bits = bits * 2;
        lonMax = lonMid;
      }
    } else {
      const latMid = (latMin + latMax) / 2;
      if (lat >= latMid) {
        bits = bits * 2 + 1;
        latMin = latMid;
      } else {
        bits = bits * 2;
        latMax = latMid;
      }
    }

    even = !even;

    if (++bits === 5) {
      geohash += base32[bits];
      bits = 0;
    }
  }

  return geohash;
}
