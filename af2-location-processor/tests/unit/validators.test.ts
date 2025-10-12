import { describe, it, expect } from 'vitest';
import {
  validateIncidentEvent,
  validateLocationEvent,
  validateLoiUpdateEvent,
} from '../../src/domain/events/validators.js';

describe('Event Validators', () => {
  describe('validateIncidentEvent', () => {
    it('should validate correct incident event', () => {
      const event = {
        tenantId: 'tenant-123',
        name: 'Fire Incident',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: 1000,
      };

      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data).toEqual(event);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid latitude', () => {
      const event = {
        tenantId: 'tenant-123',
        name: 'Fire Incident',
        lat: 91, // Invalid latitude
        lon: -74.006,
        radiusMeters: 1000,
      };

      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Valid latitude (-90 to 90) is required');
    });

    it('should reject missing required fields', () => {
      const event = {
        lat: 40.7128,
        lon: -74.006,
        // Missing tenantId, name, radiusMeters
      };

      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('tenantId is required and must be a string');
      expect(result.errors).toContain('name is required and must be a string');
      expect(result.errors).toContain('radiusMeters must be a positive number');
    });

    it('should reject invalid data format', () => {
      const result = validateIncidentEvent('invalid');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Invalid data format');
    });
  });

  describe('validateLocationEvent', () => {
    it('should validate correct location event', () => {
      const event = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.006,
        timestamp: Date.now(),
      };

      const result = validateLocationEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data).toEqual(event);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid longitude', () => {
      const event = {
        userId: 'user-123',
        lat: 40.7128,
        lon: 181, // Invalid longitude
      };

      const result = validateLocationEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Valid longitude (-180 to 180) is required');
    });

    it('should reject missing userId', () => {
      const event = {
        lat: 40.7128,
        lon: -74.006,
        // Missing userId
      };

      const result = validateLocationEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('userId is required and must be a string');
    });
  });

  describe('validateLoiUpdateEvent', () => {
    it('should validate correct LOI update event', () => {
      const event = {
        loiId: 'loi-123',
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: 500,
        enabled: true,
      };

      const result = validateLoiUpdateEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data).toEqual(event);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid radius', () => {
      const event = {
        loiId: 'loi-123',
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: -100, // Invalid radius
        enabled: true,
      };

      const result = validateLoiUpdateEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('radiusMeters must be a positive number');
    });

    it('should reject non-boolean enabled field', () => {
      const event = {
        loiId: 'loi-123',
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: 500,
        enabled: 'true', // Should be boolean
      };

      const result = validateLoiUpdateEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('enabled must be a boolean');
    });
  });
});
