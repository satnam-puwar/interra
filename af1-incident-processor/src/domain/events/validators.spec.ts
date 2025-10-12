import { describe, it, expect } from 'vitest';
import { validateIncidentEvent, validateLocationEvent, validateLoiUpdateEvent } from './validators.js';

describe('Event Validators', () => {
  describe('validateIncidentEvent', () => {
    const validBaseEvent = {
      tenantId: 'tenant-123',
      name: 'Test Incident',
      location: { lat: 40.7128, lng: -74.006 },
      radiusMeters: 1000
    };

    describe('valid events', () => {
      it('should validate a minimal valid create event', () => {
        const event = { ...validBaseEvent };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data).toBeDefined();
        expect(result.data?.eventType).toBe('create'); // Default value
        expect(result.errors).toHaveLength(0);
      });

      it('should validate an event with explicit create eventType', () => {
        const event = { ...validBaseEvent, eventType: 'create' };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.eventType).toBe('create');
        expect(result.errors).toHaveLength(0);
      });

      it('should validate an update event', () => {
        const event = { ...validBaseEvent, eventType: 'update', incidentId: 'incident-456' };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.eventType).toBe('update');
        expect(result.data?.incidentId).toBe('incident-456');
        expect(result.errors).toHaveLength(0);
      });

      it('should validate a reindex event', () => {
        const event = { ...validBaseEvent, eventType: 'reindex', incidentId: 'incident-789' };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.eventType).toBe('reindex');
        expect(result.errors).toHaveLength(0);
      });

      it('should validate event with all optional fields', () => {
        const event = {
          ...validBaseEvent,
          description: 'Test description',
          status: 'active',
          incidentId: 'incident-123',
          incidentCreationTimestamp: 1704067200000, // 2024-01-01T00:00:00Z as Unix epoch ms
          endedAt: '2024-01-02T00:00:00Z',
          metadata: { severity: 'high', category: 'fire' }
        };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.description).toBe('Test description');
        expect(result.data?.status).toBe('active');
        expect(result.data?.metadata).toEqual({ severity: 'high', category: 'fire' });
        expect(result.errors).toHaveLength(0);
      });

      it('should preserve falsy but valid values in normalization', () => {
        const event = {
          ...validBaseEvent,
          description: '', // Empty string should be preserved
          status: '', // Empty string should be preserved
          incidentId: '', // Empty string should be preserved
          incidentCreationTimestamp: 0, // Zero should be preserved
          endedAt: '', // Empty string should be preserved
          metadata: {} // Empty object should be preserved
        };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.description).toBe('');
        expect(result.data?.status).toBe('');
        expect(result.data?.incidentId).toBe('');
        expect(result.data?.incidentCreationTimestamp).toBe(0);
        expect(result.data?.endedAt).toBe('');
        expect(result.data?.metadata).toEqual({});
        expect(result.errors).toHaveLength(0);
      });

      it('should handle edge case coordinates', () => {
        const edgeCases = [
          { location: { lat: 90, lng: 180 } },    // Max values
          { location: { lat: -90, lng: -180 } },  // Min values
          { location: { lat: 0, lng: 0 } },       // Zero values
          { location: { lat: 45.123456, lng: -123.654321 } } // Decimal precision
        ];

        edgeCases.forEach(coords => {
          const event = { ...validBaseEvent, ...coords };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(true);
        });
      });
    });

    describe('invalid events', () => {
      it('should reject null or undefined input', () => {
        expect(validateIncidentEvent(null).isValid).toBe(false);
        expect(validateIncidentEvent(undefined).isValid).toBe(false);
        expect(validateIncidentEvent(null).errors).toContain('Invalid data format');
      });

      it('should reject non-object input', () => {
        expect(validateIncidentEvent('string').isValid).toBe(false);
        expect(validateIncidentEvent(123).isValid).toBe(false);
        expect(validateIncidentEvent([]).isValid).toBe(false);
        expect(validateIncidentEvent(true).isValid).toBe(false);
      });

      it('should reject missing tenantId', () => {
        const event = { ...validBaseEvent };
        delete (event as any).tenantId;
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('tenantId is required and must be a string');
      });

      it('should reject invalid tenantId types', () => {
        const invalidTenantIds = [null, undefined, 123, true, {}, []];
        
        invalidTenantIds.forEach(tenantId => {
          const event = { ...validBaseEvent, tenantId };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(false);
          expect(result.errors).toContain('tenantId is required and must be a string');
        });
      });

      it('should reject missing name', () => {
        const event = { ...validBaseEvent };
        delete (event as any).name;
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('name is required and must be a string');
      });

      it('should reject invalid coordinates', () => {
        const invalidLocationCases = [
          { location: { lat: 91, lng: 0 } },     // lat > 90
          { location: { lat: -91, lng: 0 } },    // lat < -90
          { location: { lat: 0, lng: 181 } },    // lng > 180
          { location: { lat: 0, lng: -181 } },   // lng < -180
          { location: { lat: 'invalid', lng: 0 } }, // non-number lat
          { location: { lat: 0, lng: 'invalid' } }, // non-number lng
          { location: { lat: null, lng: 0 } },   // null lat
          { location: { lat: 0, lng: undefined } }, // undefined lng
          { location: 'invalid' },               // location not an object
          { location: [40.7128, -74.006] }       // location as array
        ];

        invalidLocationCases.forEach(coords => {
          const event = { ...validBaseEvent, ...coords };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(false);
        });

        // Test missing location separately
        const eventWithoutLocation = { ...validBaseEvent };
        delete (eventWithoutLocation as any).location;
        const resultWithoutLocation = validateIncidentEvent(eventWithoutLocation);
        expect(resultWithoutLocation.isValid).toBe(false);
        expect(resultWithoutLocation.errors).toContain('location is required and must be an object');
      });

      it('should reject invalid radiusMeters', () => {
        const invalidRadii = [0, -100, 'invalid', null, undefined];
        
        invalidRadii.forEach(radiusMeters => {
          const event = { ...validBaseEvent, radiusMeters };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(false);
          expect(result.errors).toContain('radiusMeters must be a positive number');
        });
      });

      it('should reject invalid eventType', () => {
        const event = { ...validBaseEvent, eventType: 'invalid' };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('eventType must be one of: create, update, reindex');
      });

      it('should reject invalid optional field types', () => {
        const invalidFields = [
          { description: 123 },
          { status: true },
          { incidentId: {} },
          { incidentCreationTimestamp: 'invalid-string' }, // Now expects number, not string
          { endedAt: null },
          { metadata: 'invalid' },
          { metadata: [] }
        ];

        invalidFields.forEach(field => {
          const event = { ...validBaseEvent, ...field };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(false);
        });
      });

      it('should collect multiple validation errors', () => {
        const event = {
          // Missing tenantId and name
          lat: 'invalid',
          lon: 181,
          radiusMeters: -100,
          eventType: 'invalid'
        };
        const result = validateIncidentEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(1);
        expect(result.errors).toContain('tenantId is required and must be a string');
        expect(result.errors).toContain('name is required and must be a string');
      });
    });
  });

  describe('validateLocationEvent', () => {
    const validBaseEvent = {
      userId: 'user-123',
      lat: 40.7128,
      lon: -74.006
    };

    describe('valid events', () => {
      it('should validate a minimal valid location event', () => {
        const event = { ...validBaseEvent };
        const result = validateLocationEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data).toBeDefined();
        expect(result.errors).toHaveLength(0);
      });

      it('should validate event with all optional fields', () => {
        const event = {
          ...validBaseEvent,
          proximityKm: 5.5,
          timestamp: Date.now(),
          metadata: { source: 'mobile', accuracy: 10 }
        };
        const result = validateLocationEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.proximityKm).toBe(5.5);
        expect(result.data?.metadata).toEqual({ source: 'mobile', accuracy: 10 });
        expect(result.errors).toHaveLength(0);
      });
    });

    describe('invalid events', () => {
      it('should reject missing userId', () => {
        const event = { ...validBaseEvent };
        delete (event as any).userId;
        const result = validateLocationEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('userId is required and must be a string');
      });

      it('should reject invalid proximityKm', () => {
        const event = { ...validBaseEvent, proximityKm: -1 };
        const result = validateLocationEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('proximityKm must be a positive number if provided');
      });

      it('should reject invalid timestamp', () => {
        const event = { ...validBaseEvent, timestamp: 'invalid' };
        const result = validateLocationEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('timestamp must be a number if provided');
      });
    });
  });

  describe('validateLoiUpdateEvent', () => {
    const validBaseEvent = {
      tenantId: 'tenant-123',
      loiId: 'loi-123',
      userId: 'user-456',
      name: 'Test LOI',
      location: { lat: 40.7128, lng: -74.006 },
      radiusMeters: 1000,
      enabled: true
    };

    describe('valid events', () => {
      it('should validate a minimal valid LOI update event', () => {
        const event = { ...validBaseEvent };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data).toBeDefined();
        expect(result.data?.eventType).toBe('upsert'); // Default value
        expect(result.errors).toHaveLength(0);
      });

      it('should validate event with explicit eventType', () => {
        const event = { ...validBaseEvent, eventType: 'reindex' };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.eventType).toBe('reindex');
        expect(result.errors).toHaveLength(0);
      });

      it('should validate event with optional fields', () => {
        const event = {
          ...validBaseEvent,
          incidentCreationTimestamp: 1704067200000 // 2024-01-01T00:00:00Z as Unix epoch ms
        };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(true);
        expect(result.data?.incidentCreationTimestamp).toBe(1704067200000);
        expect(result.errors).toHaveLength(0);
      });
    });

    describe('invalid events', () => {
      it('should reject missing tenantId', () => {
        const event = { ...validBaseEvent };
        delete (event as any).tenantId;
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('tenantId is required and must be a string');
      });

      it('should reject missing loiId', () => {
        const event = { ...validBaseEvent };
        delete (event as any).loiId;
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('loiId is required and must be a string');
      });

      it('should reject missing userId', () => {
        const event = { ...validBaseEvent };
        delete (event as any).userId;
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('userId is required and must be a string');
      });

      it('should reject missing name', () => {
        const event = { ...validBaseEvent };
        delete (event as any).name;
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('name is required and must be a string');
      });

      it('should reject invalid enabled field', () => {
        const event = { ...validBaseEvent, enabled: 'true' };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('enabled must be a boolean');
      });

      it('should reject invalid eventType', () => {
        const event = { ...validBaseEvent, eventType: 'invalid' };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('eventType must be one of: upsert, reindex');
      });

      it('should reject missing location', () => {
        const event = { ...validBaseEvent };
        delete (event as any).location;
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location is required and must be an object');
      });

      it('should reject invalid location (not an object)', () => {
        const event = { ...validBaseEvent, location: 'invalid' };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location is required and must be an object');
      });

      it('should reject location as array', () => {
        const event = { ...validBaseEvent, location: [40.7128, -74.006] };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location is required and must be an object');
      });

      it('should reject invalid location.lat', () => {
        const event = { ...validBaseEvent, location: { lat: 'invalid', lng: -74.006 } };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location.lat is required and must be a number between -90 and 90');
      });

      it('should reject location.lat out of bounds', () => {
        const event = { ...validBaseEvent, location: { lat: 91, lng: -74.006 } };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location.lat is required and must be a number between -90 and 90');
      });

      it('should reject invalid location.lng', () => {
        const event = { ...validBaseEvent, location: { lat: 40.7128, lng: 'invalid' } };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location.lng is required and must be a number between -180 and 180');
      });

      it('should reject location.lng out of bounds', () => {
        const event = { ...validBaseEvent, location: { lat: 40.7128, lng: 181 } };
        const result = validateLoiUpdateEvent(event);

        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('location.lng is required and must be a number between -180 and 180');
      });
    });
  });
});