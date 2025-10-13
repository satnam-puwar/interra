import { v4 as uuidv4 } from 'uuid';
import { calculateRegionId } from '../geospatial/geohash.js';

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

// Re-export calculateRegionId from the canonical geohash implementation
export { calculateRegionId };
