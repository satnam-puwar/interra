import { describe, it, expect } from 'vitest';
import { validateIncidentEvent, validateLocationEvent, validateLoiUpdateEvent } from './validators';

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

    it('sets default eventType=create when missing', () => {
      const event = {
        tenantId: 't',
        name: 'Incident',
        lat: 1,
        lon: 1,
        radiusMeters: 10,
      };
      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data?.eventType).toBe('create');
    });

    it('rejects invalid status and collects multiple errors', () => {
      const bad = {
        tenantId: undefined,
        name: 'x',
        lat: 100, // invalid
        lon: -200, // invalid
        radiusMeters: 0, // invalid
        status: 'foo', // invalid
      } as unknown as Record<string, unknown>;
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'tenantId is required and must be a string',
          'Valid latitude (-90 to 90) is required',
          'Valid longitude (-180 to 180) is required',
          'radiusMeters must be a positive number',
          'status must be one of: active, inactive, resolved',
        ]),
      );
    });

    it('rejects non-object or null input', () => {
      expect(validateIncidentEvent(null).isValid).toBe(false);
      expect(validateIncidentEvent('str').isValid).toBe(false);
    });

    it('validates optional fields and allowed status/eventType', () => {
      const event = {
        tenantId: 'tenant-1',
        name: 'Fire',
        lat: 10,
        lon: 20,
        radiusMeters: 50,
        status: 'active',
        incidentId: 'inc-1',
        incidentCreationTimestamp: '2024-01-01T00:00:00Z',
        endedAt: '2024-01-02T00:00:00Z',
        metadata: { a: 1 },
        eventType: 'update',
        description: 'desc',
      };
      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('rejects invalid optional types (metadata array, wrong timestamps)', () => {
      const event = {
        tenantId: 'tenant-1',
        name: 'Fire',
        lat: 10,
        lon: 20,
        radiusMeters: 50,
        metadata: [],
        incidentCreationTimestamp: 123,
        endedAt: 456,
      } as unknown as Record<string, unknown>;
      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'metadata must be an object if provided',
          'incidentCreationTimestamp must be a string if provided',
          'endedAt must be a string if provided',
        ]),
      );
    });
  });

  describe('validateLocationEvent', () => {
    it('should validate correct location event', () => {
      const event = { userId: 'user-123', lat: 40.7128, lon: -74.006, timestamp: Date.now() };
      const result = validateLocationEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data).toEqual(event);
    });

    it('rejects missing userId and out-of-range lat/lon', () => {
      const bad = { userId: undefined, lat: -100, lon: 200 } as unknown as Record<string, unknown>;
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'userId is required and must be a string',
          'Valid latitude (-90 to 90) is required',
          'Valid longitude (-180 to 180) is required',
        ]),
      );
    });

    it('rejects invalid proximityKm and timestamp and metadata', () => {
      const bad = {
        userId: 'u1',
        lat: 1,
        lon: 1,
        proximityKm: 0,
        timestamp: 'now',
        metadata: [],
      } as unknown as Record<string, unknown>;
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'proximityKm must be a positive number if provided',
          'timestamp must be a number if provided',
          'metadata must be an object if provided',
        ]),
      );
    });

    it('rejects null metadata', () => {
      const bad = {
        userId: 'u1',
        lat: 1,
        lon: 1,
        metadata: null,
      } as unknown as Record<string, unknown>;
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['metadata must be an object if provided']),
      );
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

    it('sets default eventType=upsert when missing', () => {
      const event = {
        loiId: 'l',
        userId: 'u',
        lat: 1,
        lon: 1,
        radiusMeters: 10,
        enabled: false,
      };
      const result = validateLoiUpdateEvent(event);
      expect(result.isValid).toBe(true);
      expect(result.data?.eventType).toBe('upsert');
    });

    it('rejects invalid eventType and wrong field types', () => {
      const bad = {
        loiId: 1,
        userId: 'u',
        lat: 91,
        lon: -181,
        radiusMeters: -1,
        enabled: 'yes',
        incidentCreationTimestamp: 123,
        eventType: 'noop',
      } as unknown as Record<string, unknown>;
      const result = validateLoiUpdateEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'loiId is required and must be a string',
          'Valid latitude (-90 to 90) is required',
          'Valid longitude (-180 to 180) is required',
          'radiusMeters must be a positive number',
          'enabled must be a boolean',
          'incidentCreationTimestamp must be a string if provided',
          'eventType must be one of: upsert, reindex',
        ]),
      );
    });
  });
});
