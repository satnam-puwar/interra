import { describe, it, expect } from 'vitest';
import { calculateDistance, isWithinRadius } from './distance.js';

describe('Distance Calculations', () => {
  describe('calculateDistance', () => {
    it('should calculate distance between two identical points', () => {
      const distance = calculateDistance(40.7128, -74.006, 40.7128, -74.006);
      expect(distance).toBe(0);
    });

    it('should calculate distance between two points in New York', () => {
      // Distance between Times Square and Central Park (approximately 3.1 km)
      const distance = calculateDistance(40.7589, -73.9851, 40.7829, -73.9654);
      expect(distance).toBeGreaterThan(2000);
      expect(distance).toBeLessThan(3500);
    });

    it('should calculate distance between two points across the Atlantic', () => {
      // Distance between New York and London (approximately 5,585 km)
      const distance = calculateDistance(40.7128, -74.006, 51.5074, -0.1278);
      expect(distance).toBeGreaterThan(5500000);
      expect(distance).toBeLessThan(5700000);
    });

    it('should calculate distance between antipodal points', () => {
      // Distance between North Pole and South Pole (approximately 20,015 km)
      const distance = calculateDistance(90, 0, -90, 0);
      expect(distance).toBeGreaterThan(20000000);
      expect(distance).toBeLessThan(20020000);
    });

    it('should calculate distance between points on the equator', () => {
      // Distance between two points on the equator (approximately 111 km per degree)
      const distance = calculateDistance(0, 0, 0, 1);
      expect(distance).toBeGreaterThan(110000);
      expect(distance).toBeLessThan(112000);
    });

    it('should calculate distance between points at different latitudes', () => {
      // Distance between points at different latitudes
      const distance = calculateDistance(0, 0, 1, 0);
      expect(distance).toBeGreaterThan(110000);
      expect(distance).toBeLessThan(112000);
    });

    it('should handle negative coordinates', () => {
      // Distance between points with negative coordinates
      const distance = calculateDistance(-40.7128, -74.006, -40.7829, -73.9654);
      expect(distance).toBeGreaterThan(0);
      expect(distance).toBeLessThan(10000);
    });

    it('should handle coordinates at the poles', () => {
      // Distance from North Pole to a point
      const distance = calculateDistance(90, 0, 89, 0);
      expect(distance).toBeGreaterThan(110000);
      expect(distance).toBeLessThan(112000);
    });

    it('should handle coordinates crossing the international date line', () => {
      // Distance across the international date line
      const distance = calculateDistance(0, 179, 0, -179);
      expect(distance).toBeGreaterThan(200000);
      expect(distance).toBeLessThan(250000);
    });

    it('should be symmetric (distance A to B equals distance B to A)', () => {
      const lat1 = 40.7128;
      const lon1 = -74.006;
      const lat2 = 51.5074;
      const lon2 = -0.1278;

      const distance1 = calculateDistance(lat1, lon1, lat2, lon2);
      const distance2 = calculateDistance(lat2, lon2, lat1, lon1);

      expect(distance1).toBeCloseTo(distance2, 1);
    });

    it('should handle edge case coordinates', () => {
      // Test with coordinates at the boundaries
      const distance = calculateDistance(-90, -180, 90, 180);
      expect(distance).toBeGreaterThan(20000000);
      expect(distance).toBeLessThan(20020000);
    });
  });

  describe('isWithinRadius', () => {
    it('should return true for identical points', () => {
      const result = isWithinRadius(40.7128, -74.006, 40.7128, -74.006, 1000);
      expect(result).toBe(true);
    });

    it('should return true for points within radius', () => {
      // Points within 1km radius
      const result = isWithinRadius(40.7128, -74.006, 40.7200, -74.0100, 1000);
      expect(result).toBe(true);
    });

    it('should return false for points outside radius', () => {
      // Points outside 1km radius
      const result = isWithinRadius(40.7128, -74.006, 40.8000, -74.1000, 1000);
      expect(result).toBe(false);
    });

    it('should return true for points exactly at radius boundary', () => {
      // Calculate actual distance first, then test with that radius
      const lat1 = 40.7128;
      const lon1 = -74.006;
      const lat2 = 40.7218;
      const lon2 = -74.006;
      const actualDistance = calculateDistance(lat1, lon1, lat2, lon2);
      
      const result = isWithinRadius(lat1, lon1, lat2, lon2, actualDistance);
      expect(result).toBe(true);
    });

    it('should handle zero radius', () => {
      const result = isWithinRadius(40.7128, -74.006, 40.7200, -74.0100, 0);
      expect(result).toBe(false);
    });

    it('should handle very large radius', () => {
      const result = isWithinRadius(40.7128, -74.006, 51.5074, -0.1278, 10000000);
      expect(result).toBe(true);
    });

    it('should handle negative radius gracefully', () => {
      const result = isWithinRadius(40.7128, -74.006, 40.7200, -74.0100, -1000);
      expect(result).toBe(false);
    });

    it('should work with coordinates at different latitudes', () => {
      const result = isWithinRadius(0, 0, 0.01, 0.01, 2000);
      expect(result).toBe(true);
    });

    it('should work with coordinates crossing the international date line', () => {
      const result = isWithinRadius(0, 179, 0, -179, 300000);
      expect(result).toBe(true);
    });

    it('should handle edge case coordinates', () => {
      const result = isWithinRadius(-90, -180, 90, 180, 20020000);
      expect(result).toBe(true);
    });

    it('should be consistent with calculateDistance', () => {
      const lat1 = 40.7128;
      const lon1 = -74.006;
      const lat2 = 40.7200;
      const lon2 = -74.0100;
      const radius = 1000;

      const distance = calculateDistance(lat1, lon1, lat2, lon2);
      const isWithin = isWithinRadius(lat1, lon1, lat2, lon2, radius);

      if (distance <= radius) {
        expect(isWithin).toBe(true);
      } else {
        expect(isWithin).toBe(false);
      }
    });
  });
});
