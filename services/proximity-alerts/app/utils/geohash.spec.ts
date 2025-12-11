import { describe, it, expect } from 'vitest';
import { encodeGeohash } from './geohash';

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

  it('validates latitude and longitude ranges', () => {
    expect(() => encodeGeohash(-91, 0, 5)).toThrow(RangeError);
    expect(() => encodeGeohash(91, 0, 5)).toThrow(RangeError);
    expect(() => encodeGeohash(0, -181, 5)).toThrow(RangeError);
    expect(() => encodeGeohash(0, 181, 5)).toThrow(RangeError);
  });

  it('validates precision as a finite integer within bounds', () => {
    expect(() => encodeGeohash(0, 0, 0)).toThrow(RangeError);
    expect(() => encodeGeohash(0, 0, 13)).toThrow(RangeError);
    expect(() => encodeGeohash(0, 0, Number.NaN as any)).toThrow(TypeError);
    expect(() => encodeGeohash(0, 0, Infinity as any)).toThrow(TypeError);
    expect(() => encodeGeohash(0, 0, 5.5 as any)).toThrow(TypeError);
  });

  it('validates latitude is a finite number', () => {
    expect(() => encodeGeohash(Number.NaN, 0, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(Infinity, 0, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(-Infinity, 0, 5)).toThrow(TypeError);
    expect(() => encodeGeohash('0' as any, 0, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(null as any, 0, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(undefined as any, 0, 5)).toThrow(TypeError);
  });

  it('validates longitude is a finite number', () => {
    expect(() => encodeGeohash(0, Number.NaN, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(0, Infinity, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(0, -Infinity, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(0, '0' as any, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(0, null as any, 5)).toThrow(TypeError);
    expect(() => encodeGeohash(0, undefined as any, 5)).toThrow(TypeError);
  });

  it('handles precision at minimum and maximum bounds', () => {
    expect(encodeGeohash(0, 0, 1)).toHaveLength(1);
    expect(encodeGeohash(0, 0, 12)).toHaveLength(12); // MAX_PRECISION is 12
    expect(() => encodeGeohash(0, 0, 13)).toThrow(RangeError);
  });

  it('handles coordinates at exact boundaries', () => {
    expect(() => encodeGeohash(-90, 0, 5)).not.toThrow();
    expect(() => encodeGeohash(90, 0, 5)).not.toThrow();
    expect(() => encodeGeohash(0, -180, 5)).not.toThrow();
    expect(() => encodeGeohash(0, 180, 5)).not.toThrow();
  });

  it('produces different hashes for different coordinates', () => {
    const hash1 = encodeGeohash(37.7749, -122.4194, 5);
    const hash2 = encodeGeohash(51.5074, -0.1278, 5);
    expect(hash1).not.toBe(hash2);
  });

  it('produces longer hashes with higher precision for same coordinates', () => {
    const lat = 40.6892;
    const lon = -74.0445;
    const hash5 = encodeGeohash(lat, lon, 5);
    const hash10 = encodeGeohash(lat, lon, 10);
    expect(hash10.length).toBeGreaterThan(hash5.length);
    expect(hash10.startsWith(hash5)).toBe(true); // Higher precision should start with lower precision
  });
});
