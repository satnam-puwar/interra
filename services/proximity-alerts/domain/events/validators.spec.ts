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
      expect(result.data).toEqual({ ...event, eventType: 'create' });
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

    it('rejects coordinates exactly at (0, 0)', () => {
      const bad = {
        tenantId: 't',
        name: 'Zero',
        lat: 0,
        lon: 0,
        radiusMeters: 10,
      };
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['Coordinates (0, 0) are not allowed']));
    });

    it('accepts boundary coordinates at lat ±90 and lon ±180', () => {
      const e1 = { tenantId: 't', name: 'b1', lat: 90, lon: 180, radiusMeters: 10 };
      const e2 = { tenantId: 't', name: 'b2', lat: -90, lon: -180, radiusMeters: 10 };
      expect(validateIncidentEvent(e1).isValid).toBe(true);
      expect(validateIncidentEvent(e2).isValid).toBe(true);
    });

    it('rejects large metadata payloads over the configured limit', () => {
      const big = 'a'.repeat(9000);
      const bad = {
        tenantId: 't',
        name: 'big',
        lat: 1,
        lon: 1,
        radiusMeters: 10,
        metadata: { big },
      } as const;
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['metadata exceeds maximum size']));
    });

    it('rejects coordinates with excessive decimal precision', () => {
      const bad = {
        tenantId: 't',
        name: 'p',
        lat: 10.123456789,
        lon: -20.987654321,
        radiusMeters: 10,
      };
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['coordinate precision exceeds limit']));
    });

    it('rejects unreasonably large radiusMeters values', () => {
      const bad = { tenantId: 't', name: 'r', lat: 10, lon: 10, radiusMeters: 1e12 };
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['radiusMeters/proximityKm exceeds maximum allowed value']),
      );
    });

    it('rejects non-string status with both type and allowed-value errors', () => {
      const bad = {
        tenantId: 't',
        name: 'x',
        lat: 10,
        lon: 10,
        radiusMeters: 10,
        status: 123,
      } as any;
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          'status must be a string if provided',
          'status must be one of: active, inactive, resolved',
        ]),
      );
    });

    it('rejects non-string incidentId when provided', () => {
      const bad = {
        tenantId: 't',
        name: 'x',
        lat: 10,
        lon: 10,
        radiusMeters: 10,
        incidentId: 42,
      } as any;
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['incidentId must be a string if provided']),
      );
    });

    it('rejects invalid eventType value for incident', () => {
      const bad = {
        tenantId: 't',
        name: 'x',
        lat: 10,
        lon: 10,
        radiusMeters: 10,
        eventType: 'delete',
      } as any;
      const result = validateIncidentEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['eventType must be one of: create, update, reindex']),
      );
    });

    it('accepts coordinates with exactly max decimal precision', () => {
      const event = {
        tenantId: 't',
        name: 'precise',
        lat: 10.123456,
        lon: -20.654321,
        radiusMeters: 10,
      } as const;
      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(true);
    });

    it('handles circular metadata by ignoring size error and remaining valid', () => {
      const meta: any = { a: 1 };
      meta.self = meta; // circular reference -> JSON.stringify throws
      const event = {
        tenantId: 't',
        name: 'circular',
        lat: 10,
        lon: 10,
        radiusMeters: 10,
        metadata: meta,
      } as any;
      const result = validateIncidentEvent(event);
      expect(result.isValid).toBe(true);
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

    it('accepts boundary lat/lon', () => {
      const e1 = { userId: 'u', lat: 90, lon: 180 };
      const e2 = { userId: 'u', lat: -90, lon: -180 };
      expect(validateLocationEvent(e1).isValid).toBe(true);
      expect(validateLocationEvent(e2).isValid).toBe(true);
    });

    it('rejects too-large proximityKm', () => {
      const bad = { userId: 'u', lat: 1, lon: 1, proximityKm: 1e9 };
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['radiusMeters/proximityKm exceeds maximum allowed value']),
      );
    });

    it('rejects excessive coordinate precision', () => {
      const bad = { userId: 'u', lat: 45.123456789, lon: -60.987654321 };
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['coordinate precision exceeds limit']));
    });

    it('rejects large metadata payloads', () => {
      const big = 'b'.repeat(9000);
      const bad = { userId: 'u', lat: 1, lon: 1, metadata: { big } };
      const result = validateLocationEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['metadata exceeds maximum size']));
    });

    it('rejects coordinates exactly at (0, 0) for location events', () => {
      const bad = { userId: 'u', lat: 0, lon: 0 };
      const result = validateLocationEvent(bad as any);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['Coordinates (0, 0) are not allowed']));
    });

    it('accepts coordinates with exactly max decimal precision for location', () => {
      const ok = { userId: 'u', lat: 1.234567, lon: -2.345678 };
      const result = validateLocationEvent(ok);
      expect(result.isValid).toBe(true);
    });

    it('handles circular metadata gracefully (no size error)', () => {
      const meta: any = { x: 1 };
      meta.loop = meta;
      const ok = { userId: 'u', lat: 1, lon: 1, metadata: meta } as any;
      const result = validateLocationEvent(ok);
      expect(result.isValid).toBe(true);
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
      expect(result.data).toEqual({ ...event, eventType: 'upsert' });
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

    it('accepts boundary lat/lon for LOI', () => {
      const e1 = { loiId: 'l', userId: 'u', lat: 90, lon: 180, radiusMeters: 10, enabled: true };
      const e2 = { loiId: 'l', userId: 'u', lat: -90, lon: -180, radiusMeters: 10, enabled: true };
      expect(validateLoiUpdateEvent(e1).isValid).toBe(true);
      expect(validateLoiUpdateEvent(e2).isValid).toBe(true);
    });

    it('rejects excessive coordinate precision for LOI', () => {
      const bad = {
        loiId: 'l',
        userId: 'u',
        lat: 10.123456789,
        lon: 10.987654321,
        radiusMeters: 10,
        enabled: true,
      };
      const result = validateLoiUpdateEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['coordinate precision exceeds limit']));
    });

    it('rejects unreasonably large radiusMeters for LOI', () => {
      const bad = { loiId: 'l', userId: 'u', lat: 10, lon: 10, radiusMeters: 1e12, enabled: true };
      const result = validateLoiUpdateEvent(bad);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining(['radiusMeters/proximityKm exceeds maximum allowed value']),
      );
    });

    it('rejects coordinates exactly at (0, 0) for LOI', () => {
      const bad = { loiId: 'l', userId: 'u', lat: 0, lon: 0, radiusMeters: 10, enabled: true };
      const result = validateLoiUpdateEvent(bad as any);
      expect(result.isValid).toBe(false);
      expect(result.errors).toEqual(expect.arrayContaining(['Coordinates (0, 0) are not allowed']));
    });

    it('accepts coordinates with exactly max decimal precision for LOI', () => {
      const ok = {
        loiId: 'l',
        userId: 'u',
        lat: 10.123456,
        lon: -10.654321,
        radiusMeters: 10,
        enabled: true,
      };
      const result = validateLoiUpdateEvent(ok);
      expect(result.isValid).toBe(true);
    });
  });
});
