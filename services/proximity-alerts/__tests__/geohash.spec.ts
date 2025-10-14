import { describe, it, expect } from 'vitest';
import { encodeGeohash } from '../app/utils/geohash';

describe('encodeGeohash', () => {
  it('encodes known coordinates with default precision (5)', () => {
    expect(encodeGeohash(37.7749, -122.4194)).toBe('9q8yy');
    expect(encodeGeohash(51.5074, -0.1278)).toBe('gcpvj');
    expect(encodeGeohash(-33.8688, 151.2093)).toBe('r3gx2');
  });

  it('supports varying precision values', () => {
    const lat = 40.6892;
    const lon = -74.0445;
    expect(encodeGeohash(lat, lon, 1)).toHaveLength(1);
    expect(encodeGeohash(lat, lon, 2)).toHaveLength(2);
    expect(encodeGeohash(lat, lon, 3)).toHaveLength(3);
    expect(encodeGeohash(lat, lon, 8)).toHaveLength(8);
  });

  it('handles boundary extremes', () => {
    expect(encodeGeohash(-90, -180, 5)).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{5}$/);
    expect(encodeGeohash(90, 180, 5)).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{5}$/);
    expect(encodeGeohash(-90, 180, 5)).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{5}$/);
    expect(encodeGeohash(90, -180, 5)).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{5}$/);
  });

  it('produces consistent results for same inputs', () => {
    const a = encodeGeohash(12.3456, 65.4321, 6);
    const b = encodeGeohash(12.3456, 65.4321, 6);
    expect(a).toBe(b);
  });
});


