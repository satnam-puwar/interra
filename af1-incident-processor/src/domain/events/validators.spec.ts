import { describe, it, expect } from 'vitest';
import { validateIncidentEvent, validateLocationEvent, validateLoiUpdateEvent } from './validators.js';

describe('Event Validators', () => {
  describe('validateIncidentEvent', () => {
    const validBaseEvent = {
      tenantId: 'tenant-123',
      name: 'Test Incident',
      lat: 40.7128,
      lon: -74.006,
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

      it('should handle edge case coordinates', () => {
        const edgeCases = [
          { lat: 90, lon: 180 },    // Max values
          { lat: -90, lon: -180 },  // Min values
          { lat: 0, lon: 0 },       // Zero values
          { lat: 45.123456, lon: -123.654321 } // Decimal precision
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
        const invalidCoords = [
          { lat: 91, lon: 0 },     // lat > 90
          { lat: -91, lon: 0 },    // lat < -90
          { lat: 0, lon: 181 },    // lon > 180
          { lat: 0, lon: -181 },   // lon < -180
          { lat: 'invalid', lon: 0 }, // non-number lat
          { lat: 0, lon: 'invalid' }, // non-number lon
          { lat: null, lon: 0 },   // null lat
          { lat: 0, lon: undefined } // undefined lon
        ];

        invalidCoords.forEach(coords => {
          const event = { ...validBaseEvent, ...coords };
          const result = validateIncidentEvent(event);
          expect(result.isValid).toBe(false);
        });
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
      loiId: 'loi-123',
      userId: 'user-456',
      lat: 40.7128,
      lon: -74.006,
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
    });
  });
});