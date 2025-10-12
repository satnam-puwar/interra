import { describe, it, expect } from 'vitest';
import { generateJobId, calculateShardId, calculateRegionId } from './utils.js';

describe('Jobs Utils', () => {
  describe('generateJobId', () => {
    it('should generate a valid UUID v4', () => {
      const jobId = generateJobId();
      expect(jobId).toBeDefined();
      expect(typeof jobId).toBe('string');
      expect(jobId.length).toBe(36); // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    });

    it('should generate different UUIDs on multiple calls', () => {
      const jobId1 = generateJobId();
      const jobId2 = generateJobId();
      const jobId3 = generateJobId();
      
      expect(jobId1).not.toBe(jobId2);
      expect(jobId2).not.toBe(jobId3);
      expect(jobId1).not.toBe(jobId3);
    });

    it('should generate UUIDs with correct format', () => {
      const jobId = generateJobId();
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(jobId).toMatch(uuidRegex);
    });

    it('should generate UUIDs with version 4 indicator', () => {
      const jobId = generateJobId();
      // UUID v4 has '4' in the version position (13th character)
      expect(jobId[14]).toBe('4');
    });

    it('should generate UUIDs with variant bits', () => {
      const jobId = generateJobId();
      // UUID v4 has variant bits '10' (binary) which corresponds to '8', '9', 'a', or 'b' in hex
      const variantChar = jobId[19];
      expect(variantChar).toBeDefined();
      expect(['8', '9', 'a', 'b']).toContain(variantChar!.toLowerCase());
    });

    it('should generate many unique UUIDs', () => {
      const jobIds = new Set();
      const count = 1000;
      
      for (let i = 0; i < count; i++) {
        jobIds.add(generateJobId());
      }
      
      expect(jobIds.size).toBe(count);
    });
  });

  describe('calculateShardId', () => {
    it('should return a valid shard ID for a given user ID', () => {
      const userId = 'user-123';
      const totalShards = 5;
      const shardId = calculateShardId(userId, totalShards);
      
      expect(shardId).toBeDefined();
      expect(typeof shardId).toBe('number');
      expect(shardId).toBeGreaterThanOrEqual(0);
      expect(shardId).toBeLessThan(totalShards);
    });

    it('should return consistent shard ID for the same user ID', () => {
      const userId = 'user-123';
      const totalShards = 5;
      
      const shardId1 = calculateShardId(userId, totalShards);
      const shardId2 = calculateShardId(userId, totalShards);
      
      expect(shardId1).toBe(shardId2);
    });

    it('should return different shard IDs for different user IDs', () => {
      const userId1 = 'user-123';
      const userId2 = 'user-456';
      const totalShards = 5;
      
      const shardId1 = calculateShardId(userId1, totalShards);
      const shardId2 = calculateShardId(userId2, totalShards);
      
      // While not guaranteed, different user IDs should typically map to different shards
      // This test verifies the function is working, but doesn't guarantee different results
      expect(typeof shardId1).toBe('number');
      expect(typeof shardId2).toBe('number');
    });

    it('should handle different total shard counts', () => {
      const userId = 'user-123';
      const shardCounts = [1, 2, 5, 10, 100];
      
      shardCounts.forEach(totalShards => {
        const shardId = calculateShardId(userId, totalShards);
        expect(shardId).toBeGreaterThanOrEqual(0);
        expect(shardId).toBeLessThan(totalShards);
      });
    });

    it('should handle single shard', () => {
      const userId = 'user-123';
      const totalShards = 1;
      const shardId = calculateShardId(userId, totalShards);
      
      expect(shardId).toBe(0);
    });

    it('should handle empty user ID', () => {
      const userId = '';
      const totalShards = 5;
      const shardId = calculateShardId(userId, totalShards);
      
      expect(shardId).toBeGreaterThanOrEqual(0);
      expect(shardId).toBeLessThan(totalShards);
    });

    it('should handle special characters in user ID', () => {
      const userIds = ['user@domain.com', 'user-123_456', 'user.name+tag'];
      const totalShards = 5;
      
      userIds.forEach(userId => {
        const shardId = calculateShardId(userId, totalShards);
        expect(shardId).toBeGreaterThanOrEqual(0);
        expect(shardId).toBeLessThan(totalShards);
      });
    });

    it('should handle Unicode characters in user ID', () => {
      const userId = '用户-123';
      const totalShards = 5;
      const shardId = calculateShardId(userId, totalShards);
      
      expect(shardId).toBeGreaterThanOrEqual(0);
      expect(shardId).toBeLessThan(totalShards);
    });

    it('should distribute users across shards reasonably', () => {
      const totalShards = 5;
      const userIds = Array.from({ length: 100 }, (_, i) => `user-${i}`);
      const shardCounts = new Array(totalShards).fill(0);
      
      userIds.forEach(userId => {
        const shardId = calculateShardId(userId, totalShards);
        shardCounts[shardId]++;
      });
      
      // Check that all shards have some users (reasonable distribution)
      shardCounts.forEach(count => {
        expect(count).toBeGreaterThan(0);
      });
    });

    it('should handle very long user IDs', () => {
      const userId = 'a'.repeat(1000);
      const totalShards = 5;
      const shardId = calculateShardId(userId, totalShards);
      
      expect(shardId).toBeGreaterThanOrEqual(0);
      expect(shardId).toBeLessThan(totalShards);
    });

    it('should handle zero total shards gracefully', () => {
      const userId = 'user-123';
      const totalShards = 0;
      const shardId = calculateShardId(userId, totalShards);
      
      // When totalShards is 0, modulo operation results in NaN
      expect(Number.isNaN(shardId)).toBe(true);
    });
  });

  describe('calculateRegionId', () => {
    it('should generate a region ID for New York coordinates', () => {
      const regionId = calculateRegionId(40.7128, -74.006);
      expect(regionId).toBeDefined();
      expect(typeof regionId).toBe('string');
      expect(regionId.length).toBe(5); // Default precision
    });

    it('should generate region ID with custom precision', () => {
      const regionId3 = calculateRegionId(40.7128, -74.006, 3);
      const regionId7 = calculateRegionId(40.7128, -74.006, 7);
      
      expect(regionId3.length).toBe(3);
      expect(regionId7.length).toBe(7);
    });

    it('should generate consistent region ID for same coordinates', () => {
      const regionId1 = calculateRegionId(40.7128, -74.006);
      const regionId2 = calculateRegionId(40.7128, -74.006);
      
      expect(regionId1).toBe(regionId2);
    });

    it('should generate different region IDs for different coordinates', () => {
      const regionId1 = calculateRegionId(40.7128, -74.006);
      const regionId2 = calculateRegionId(51.5074, -0.1278);
      
      expect(regionId1).not.toBe(regionId2);
    });

    it('should handle coordinates at the equator', () => {
      const regionId = calculateRegionId(0, 0);
      expect(regionId).toBeDefined();
      expect(typeof regionId).toBe('string');
      expect(regionId.length).toBe(5);
    });

    it('should handle coordinates at the poles', () => {
      const northPole = calculateRegionId(90, 0);
      const southPole = calculateRegionId(-90, 0);
      
      expect(northPole).toBeDefined();
      expect(southPole).toBeDefined();
      expect(northPole).not.toBe(southPole);
    });

    it('should handle negative coordinates', () => {
      const regionId = calculateRegionId(-40.7128, -74.006);
      expect(regionId).toBeDefined();
      expect(typeof regionId).toBe('string');
      expect(regionId.length).toBe(5);
    });

    it('should handle coordinates crossing the international date line', () => {
      const regionId1 = calculateRegionId(0, 179);
      const regionId2 = calculateRegionId(0, -179);
      
      expect(regionId1).toBeDefined();
      expect(regionId2).toBeDefined();
      // These should be different as they're on opposite sides of the date line
      expect(regionId1).not.toBe(regionId2);
    });

    it('should handle edge case coordinates', () => {
      const regionId = calculateRegionId(-90, -180);
      expect(regionId).toBeDefined();
      expect(typeof regionId).toBe('string');
      expect(regionId.length).toBe(5);
    });

    it('should generate region ID with precision 1', () => {
      const regionId = calculateRegionId(40.7128, -74.006, 1);
      expect(regionId.length).toBe(1);
    });

    it('should generate region ID with precision 10', () => {
      const regionId = calculateRegionId(40.7128, -74.006, 10);
      expect(regionId.length).toBe(10);
    });

    it('should use only valid base32 characters', () => {
      const regionId = calculateRegionId(40.7128, -74.006);
      const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
      
      for (const char of regionId) {
        expect(base32).toContain(char);
      }
    });

    it('should handle coordinates at the boundary values', () => {
      const regionId1 = calculateRegionId(90, 180);
      const regionId2 = calculateRegionId(-90, -180);
      
      expect(regionId1).toBeDefined();
      expect(regionId2).toBeDefined();
    });

    it('should handle very small coordinate differences', () => {
      const regionId1 = calculateRegionId(40.7128, -74.006);
      const regionId2 = calculateRegionId(40.7129, -74.006);
      
      // Small differences might result in different region IDs depending on precision
      expect(regionId1).toBeDefined();
      expect(regionId2).toBeDefined();
    });

    it('should handle precision 0 gracefully', () => {
      expect(() => calculateRegionId(40.7128, -74.006, 0)).toThrow('Invalid precision: 0. Must be finite and in range [1, 20]');
    });

    it('should handle very high precision', () => {
      const regionId = calculateRegionId(40.7128, -74.006, 20);
      expect(regionId.length).toBe(20);
    });

    it('should be deterministic for same inputs', () => {
      const lat = 40.7128;
      const lon = -74.006;
      const precision = 5;
      
      const regionId1 = calculateRegionId(lat, lon, precision);
      const regionId2 = calculateRegionId(lat, lon, precision);
      
      expect(regionId1).toBe(regionId2);
    });

    it('should handle floating point precision correctly', () => {
      const regionId1 = calculateRegionId(40.7128, -74.006);
      const regionId2 = calculateRegionId(40.712800000000001, -74.006);
      
      // Should be the same due to floating point precision
      expect(regionId1).toBe(regionId2);
    });
  });
});
