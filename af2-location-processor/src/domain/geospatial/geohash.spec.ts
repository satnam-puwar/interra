import { describe, it, expect } from 'vitest';
import { regionsForRadius, calculateRegionId } from './geohash.js';

describe('Geohash Functions', () => {
  describe('calculateRegionId', () => {
    it('should generate a geohash for New York coordinates', () => {
      const geohash = calculateRegionId(40.7128, -74.006);
      expect(geohash).toBeDefined();
      expect(typeof geohash).toBe('string');
      expect(geohash.length).toBe(5); // Default precision
    });

    it('should generate geohash with custom precision', () => {
      const geohash3 = calculateRegionId(40.7128, -74.006, 3);
      const geohash7 = calculateRegionId(40.7128, -74.006, 7);
      
      expect(geohash3.length).toBe(3);
      expect(geohash7.length).toBe(7);
    });

    it('should generate consistent geohash for same coordinates', () => {
      const geohash1 = calculateRegionId(40.7128, -74.006);
      const geohash2 = calculateRegionId(40.7128, -74.006);
      
      expect(geohash1).toBe(geohash2);
    });

    it('should generate different geohashes for different coordinates', () => {
      const geohash1 = calculateRegionId(40.7128, -74.006);
      const geohash2 = calculateRegionId(51.5074, -0.1278);
      
      expect(geohash1).not.toBe(geohash2);
    });

    it('should handle coordinates at the equator', () => {
      const geohash = calculateRegionId(0, 0);
      expect(geohash).toBeDefined();
      expect(typeof geohash).toBe('string');
      expect(geohash.length).toBe(5);
    });

    it('should handle coordinates at the poles', () => {
      const northPole = calculateRegionId(90, 0);
      const southPole = calculateRegionId(-90, 0);
      
      expect(northPole).toBeDefined();
      expect(southPole).toBeDefined();
      expect(northPole).not.toBe(southPole);
    });

    it('should handle negative coordinates', () => {
      const geohash = calculateRegionId(-40.7128, -74.006);
      expect(geohash).toBeDefined();
      expect(typeof geohash).toBe('string');
      expect(geohash.length).toBe(5);
    });

    it('should handle coordinates crossing the international date line', () => {
      const geohash1 = calculateRegionId(0, 179);
      const geohash2 = calculateRegionId(0, -179);
      
      expect(geohash1).toBeDefined();
      expect(geohash2).toBeDefined();
      // These should be different as they're on opposite sides of the date line
      expect(geohash1).not.toBe(geohash2);
    });

    it('should handle edge case coordinates', () => {
      const geohash = calculateRegionId(-90, -180);
      expect(geohash).toBeDefined();
      expect(typeof geohash).toBe('string');
      expect(geohash.length).toBe(5);
    });

    it('should generate geohash with precision 1', () => {
      const geohash = calculateRegionId(40.7128, -74.006, 1);
      expect(geohash.length).toBe(1);
    });

    it('should generate geohash with precision 10', () => {
      const geohash = calculateRegionId(40.7128, -74.006, 10);
      expect(geohash.length).toBe(10);
    });

    it('should use only valid base32 characters', () => {
      const geohash = calculateRegionId(40.7128, -74.006);
      const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
      
      for (const char of geohash) {
        expect(base32).toContain(char);
      }
    });

    it('should handle coordinates at the boundary values', () => {
      const geohash1 = calculateRegionId(90, 180);
      const geohash2 = calculateRegionId(-90, -180);
      
      expect(geohash1).toBeDefined();
      expect(geohash2).toBeDefined();
    });
  });

  describe('regionsForRadius', () => {
    it('should return regions for a small radius', () => {
      const regions = regionsForRadius(40.7128, -74.006, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should return regions for a large radius', () => {
      const regions = regionsForRadius(40.7128, -74.006, 10000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should return unique regions', () => {
      const regions = regionsForRadius(40.7128, -74.006, 5000);
      const uniqueRegions = new Set(regions);
      expect(regions.length).toBe(uniqueRegions.size);
    });

    it('should use default precision of 5', () => {
      const regions = regionsForRadius(40.7128, -74.006, 1000);
      expect(regions.length).toBeGreaterThan(0);
      regions.forEach(region => {
        expect(region.length).toBe(5);
      });
    });

    it('should use custom precision', () => {
      const regions = regionsForRadius(40.7128, -74.006, 1000, 3);
      expect(regions.length).toBeGreaterThan(0);
      regions.forEach(region => {
        expect(region.length).toBe(3);
      });
    });

    it('should return more regions for larger radius', () => {
      const smallRegions = regionsForRadius(40.7128, -74.006, 1000);
      const largeRegions = regionsForRadius(40.7128, -74.006, 5000);
      
      expect(largeRegions.length).toBeGreaterThanOrEqual(smallRegions.length);
    });

    it('should handle zero radius', () => {
      const regions = regionsForRadius(40.7128, -74.006, 0);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0); // Should still return at least the center region
    });

    it('should handle coordinates at the equator', () => {
      const regions = regionsForRadius(0, 0, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should handle coordinates at the poles', () => {
      const regions = regionsForRadius(90, 0, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should handle negative coordinates', () => {
      const regions = regionsForRadius(-40.7128, -74.006, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should handle coordinates crossing the international date line', () => {
      const regions = regionsForRadius(0, 179, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should handle edge case coordinates', () => {
      const regions = regionsForRadius(-90, -180, 1000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should return regions with valid base32 characters', () => {
      const regions = regionsForRadius(40.7128, -74.006, 1000);
      const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
      
      regions.forEach(region => {
        for (const char of region) {
          expect(base32).toContain(char);
        }
      });
    });

    it('should handle very large radius', () => {
      const regions = regionsForRadius(40.7128, -74.006, 100000);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should handle very small radius', () => {
      const regions = regionsForRadius(40.7128, -74.006, 10);
      expect(Array.isArray(regions)).toBe(true);
      expect(regions.length).toBeGreaterThan(0);
    });

    it('should be consistent for same parameters', () => {
      const regions1 = regionsForRadius(40.7128, -74.006, 1000);
      const regions2 = regionsForRadius(40.7128, -74.006, 1000);
      
      expect(regions1.length).toBe(regions2.length);
      // Sort both arrays to compare contents
      const sorted1 = [...regions1].sort();
      const sorted2 = [...regions2].sort();
      expect(sorted1).toEqual(sorted2);
    });

    it('should handle different precision levels', () => {
      const regions3 = regionsForRadius(40.7128, -74.006, 1000, 3);
      const regions5 = regionsForRadius(40.7128, -74.006, 1000, 5);
      const regions7 = regionsForRadius(40.7128, -74.006, 1000, 7);
      
      expect(regions3.length).toBeGreaterThan(0);
      expect(regions5.length).toBeGreaterThan(0);
      expect(regions7.length).toBeGreaterThan(0);
      
      // Higher precision should generally return more regions
      expect(regions7.length).toBeGreaterThanOrEqual(regions5.length);
      expect(regions5.length).toBeGreaterThanOrEqual(regions3.length);
    });
  });
});
