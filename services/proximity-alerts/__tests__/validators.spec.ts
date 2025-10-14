import { describe, it, expect } from 'vitest';
import {
  validateIncidentEvent,
  validateLocationEvent,
  validateLoiUpdateEvent,
} from '../domain/events/validators.ts';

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
  });

  // The rest of the validations are already thoroughly covered in original spec; keep one smoke test per type
  describe('validateLocationEvent', () => {
    it('should validate correct location event', () => {
      const event = { userId: 'user-123', lat: 40.7128, lon: -74.006, timestamp: Date.now() };
      const result = validateLocationEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data).toEqual(event);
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
    });
  });
});
