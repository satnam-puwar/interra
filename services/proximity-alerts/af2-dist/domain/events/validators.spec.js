"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const validators_ts_1 = require("./validators.ts");
(0, vitest_1.describe)('Event Validators', () => {
    (0, vitest_1.describe)('validateIncidentEvent', () => {
        (0, vitest_1.it)('should validate correct incident event', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
        (0, vitest_1.it)('should reject invalid latitude', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 91, // Invalid latitude
                lon: -74.006,
                radiusMeters: 1000,
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid latitude (-90 to 90) is required');
        });
        (0, vitest_1.it)('should reject missing required fields', () => {
            const event = {
                lat: 40.7128,
                lon: -74.006,
                // Missing tenantId, name, radiusMeters
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('tenantId is required and must be a string');
            (0, vitest_1.expect)(result.errors).toContain('name is required and must be a string');
            (0, vitest_1.expect)(result.errors).toContain('radiusMeters must be a positive number');
        });
        (0, vitest_1.it)('should reject invalid data format', () => {
            const result = (0, validators_ts_1.validateIncidentEvent)('invalid');
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject null data', () => {
            const result = (0, validators_ts_1.validateIncidentEvent)(null);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject invalid longitude', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: 181, // Invalid longitude
                radiusMeters: 1000,
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid longitude (-180 to 180) is required');
        });
        (0, vitest_1.it)('should reject negative radius', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: -100, // Invalid radius
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('radiusMeters must be a positive number');
        });
        (0, vitest_1.it)('should reject zero radius', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 0, // Invalid radius
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('radiusMeters must be a positive number');
        });
        (0, vitest_1.it)('should reject non-string tenantId', () => {
            const event = {
                tenantId: 123, // Should be string
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('tenantId is required and must be a string');
        });
        (0, vitest_1.it)('should reject non-string name', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 123, // Should be string
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('name is required and must be a string');
        });
        (0, vitest_1.it)('should reject non-string description', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                description: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('description must be a string if provided');
        });
        (0, vitest_1.it)('should reject non-string status', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                status: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('status must be a string if provided');
        });
        (0, vitest_1.it)('should reject invalid status value', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                status: 'invalid-status', // Invalid status
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('status must be one of: active, inactive, resolved');
        });
        (0, vitest_1.it)('should accept valid status values', () => {
            const statuses = ['active', 'inactive', 'resolved'];
            statuses.forEach(status => {
                const event = {
                    tenantId: 'tenant-123',
                    name: 'Fire Incident',
                    lat: 40.7128,
                    lon: -74.006,
                    radiusMeters: 1000,
                    status,
                };
                const result = (0, validators_ts_1.validateIncidentEvent)(event);
                (0, vitest_1.expect)(result.isValid).toBe(true);
                (0, vitest_1.expect)(result.data?.status).toBe(status);
            });
        });
        (0, vitest_1.it)('should reject non-string incidentId', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                incidentId: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('incidentId must be a string if provided');
        });
        (0, vitest_1.it)('should reject non-string incidentCreationTimestamp', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                incidentCreationTimestamp: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('incidentCreationTimestamp must be a string if provided');
        });
        (0, vitest_1.it)('should reject non-string endedAt', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                endedAt: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('endedAt must be a string if provided');
        });
        (0, vitest_1.it)('should reject non-object metadata', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                metadata: 'invalid', // Should be object
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('metadata must be an object if provided');
        });
        (0, vitest_1.it)('should reject array metadata', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                metadata: ['invalid'], // Should be object, not array
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('metadata must be an object if provided');
        });
        (0, vitest_1.it)('should reject invalid eventType', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                eventType: 'invalid', // Invalid eventType
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('eventType must be one of: create, update, reindex');
        });
        (0, vitest_1.it)('should accept valid eventType values', () => {
            const eventTypes = ['create', 'update', 'reindex'];
            eventTypes.forEach(eventType => {
                const event = {
                    tenantId: 'tenant-123',
                    name: 'Fire Incident',
                    lat: 40.7128,
                    lon: -74.006,
                    radiusMeters: 1000,
                    eventType,
                };
                const result = (0, validators_ts_1.validateIncidentEvent)(event);
                (0, vitest_1.expect)(result.isValid).toBe(true);
                (0, vitest_1.expect)(result.data?.eventType).toBe(eventType);
            });
        });
        (0, vitest_1.it)('should set default eventType when not provided', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                // No eventType provided
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data?.eventType).toBe('create');
        });
        (0, vitest_1.it)('should validate complete incident event with all optional fields', () => {
            const event = {
                tenantId: 'tenant-123',
                name: 'Fire Incident',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 1000,
                description: 'A fire incident',
                status: 'active',
                incidentId: 'incident-123',
                incidentCreationTimestamp: '2023-01-01T00:00:00Z',
                endedAt: '2023-01-02T00:00:00Z',
                metadata: { severity: 'high' },
                eventType: 'create',
            };
            const result = (0, validators_ts_1.validateIncidentEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
    });
    (0, vitest_1.describe)('validateLocationEvent', () => {
        (0, vitest_1.it)('should validate correct location event', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                timestamp: Date.now(),
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
        (0, vitest_1.it)('should reject invalid longitude', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: 181, // Invalid longitude
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid longitude (-180 to 180) is required');
        });
        (0, vitest_1.it)('should reject missing userId', () => {
            const event = {
                lat: 40.7128,
                lon: -74.006,
                // Missing userId
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('userId is required and must be a string');
        });
        (0, vitest_1.it)('should reject invalid data format', () => {
            const result = (0, validators_ts_1.validateLocationEvent)('invalid');
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject null data', () => {
            const result = (0, validators_ts_1.validateLocationEvent)(null);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject invalid latitude', () => {
            const event = {
                userId: 'user-123',
                lat: 91, // Invalid latitude
                lon: -74.006,
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid latitude (-90 to 90) is required');
        });
        (0, vitest_1.it)('should reject non-string userId', () => {
            const event = {
                userId: 123, // Should be string
                lat: 40.7128,
                lon: -74.006,
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('userId is required and must be a string');
        });
        (0, vitest_1.it)('should reject negative proximityKm', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                proximityKm: -5, // Invalid proximity
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('proximityKm must be a positive number if provided');
        });
        (0, vitest_1.it)('should reject zero proximityKm', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                proximityKm: 0, // Invalid proximity
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('proximityKm must be a positive number if provided');
        });
        (0, vitest_1.it)('should reject non-number proximityKm', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                proximityKm: '5', // Should be number
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('proximityKm must be a positive number if provided');
        });
        (0, vitest_1.it)('should reject non-number timestamp', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                timestamp: '1234567890', // Should be number
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('timestamp must be a number if provided');
        });
        (0, vitest_1.it)('should reject non-object metadata', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                metadata: 'invalid', // Should be object
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('metadata must be an object if provided');
        });
        (0, vitest_1.it)('should reject array metadata', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                metadata: ['invalid'], // Should be object, not array
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('metadata must be an object if provided');
        });
        (0, vitest_1.it)('should validate location event with all optional fields', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                proximityKm: 5,
                timestamp: Date.now(),
                metadata: { source: 'gps' },
            };
            const result = (0, validators_ts_1.validateLocationEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
    });
    (0, vitest_1.describe)('validateLoiUpdateEvent', () => {
        (0, vitest_1.it)('should validate correct LOI update event', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
        (0, vitest_1.it)('should reject invalid radius', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: -100, // Invalid radius
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('radiusMeters must be a positive number');
        });
        (0, vitest_1.it)('should reject non-boolean enabled field', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: 'true', // Should be boolean
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('enabled must be a boolean');
        });
        (0, vitest_1.it)('should reject invalid data format', () => {
            const result = (0, validators_ts_1.validateLoiUpdateEvent)('invalid');
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject null data', () => {
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(null);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Invalid data format');
        });
        (0, vitest_1.it)('should reject missing loiId', () => {
            const event = {
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                // Missing loiId
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('loiId is required and must be a string');
        });
        (0, vitest_1.it)('should reject missing userId', () => {
            const event = {
                loiId: 'loi-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                // Missing userId
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('userId is required and must be a string');
        });
        (0, vitest_1.it)('should reject invalid latitude', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 91, // Invalid latitude
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid latitude (-90 to 90) is required');
        });
        (0, vitest_1.it)('should reject invalid longitude', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: 181, // Invalid longitude
                radiusMeters: 500,
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('Valid longitude (-180 to 180) is required');
        });
        (0, vitest_1.it)('should reject zero radius', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 0, // Invalid radius
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('radiusMeters must be a positive number');
        });
        (0, vitest_1.it)('should reject non-string loiId', () => {
            const event = {
                loiId: 123, // Should be string
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('loiId is required and must be a string');
        });
        (0, vitest_1.it)('should reject non-string userId', () => {
            const event = {
                loiId: 'loi-123',
                userId: 123, // Should be string
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('userId is required and must be a string');
        });
        (0, vitest_1.it)('should reject non-string incidentCreationTimestamp', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                incidentCreationTimestamp: 123, // Should be string
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('incidentCreationTimestamp must be a string if provided');
        });
        (0, vitest_1.it)('should reject invalid eventType', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                eventType: 'invalid', // Invalid eventType
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(false);
            (0, vitest_1.expect)(result.errors).toContain('eventType must be one of: upsert, reindex');
        });
        (0, vitest_1.it)('should accept valid eventType values', () => {
            const eventTypes = ['upsert', 'reindex'];
            eventTypes.forEach(eventType => {
                const event = {
                    loiId: 'loi-123',
                    userId: 'user-123',
                    lat: 40.7128,
                    lon: -74.006,
                    radiusMeters: 500,
                    enabled: true,
                    eventType,
                };
                const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
                (0, vitest_1.expect)(result.isValid).toBe(true);
                (0, vitest_1.expect)(result.data?.eventType).toBe(eventType);
            });
        });
        (0, vitest_1.it)('should set default eventType when not provided', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                // No eventType provided
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data?.eventType).toBe('upsert');
        });
        (0, vitest_1.it)('should validate complete LOI update event with all optional fields', () => {
            const event = {
                loiId: 'loi-123',
                userId: 'user-123',
                lat: 40.7128,
                lon: -74.006,
                radiusMeters: 500,
                enabled: true,
                incidentCreationTimestamp: '2023-01-01T00:00:00Z',
                eventType: 'upsert',
            };
            const result = (0, validators_ts_1.validateLoiUpdateEvent)(event);
            (0, vitest_1.expect)(result.isValid).toBe(true);
            (0, vitest_1.expect)(result.data).toEqual(event);
            (0, vitest_1.expect)(result.errors).toHaveLength(0);
        });
    });
});
