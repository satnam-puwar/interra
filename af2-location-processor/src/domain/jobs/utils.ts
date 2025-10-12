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
