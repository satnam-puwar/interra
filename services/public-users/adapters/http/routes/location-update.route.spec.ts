import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import locationUpdateRoute from './location-update.route';
import { UUID } from '@intterra/shared-domain/value-objects';
import { errorHandlerPlugin, DEFAULT_UUID } from '@intterra/http';
import { ForbiddenError, BadValueError } from '@intterra/errors';

describe('POST /location-update', () => {
  let fastify: FastifyInstance;
  const mockService = {
    processLocationUpdate: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockService.processLocationUpdate.mockResolvedValue(undefined);

    fastify = Fastify();

    // Set custom error handler to convert domain errors to HTTP status codes
    fastify.setErrorHandler(errorHandlerPlugin);

    // Mock DI container with service
    const diContainer = {
      locationUpdateService: mockService,
    };
    fastify.decorate('diContainer', diContainer as any);

    // Mock authentication/authorization
    fastify.decorateRequest('principal', {
      getter: function () {
        return {
          authenticated: true,
          userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
          tenantId: DEFAULT_UUID,
        };
      },
    });

    // Register route
    await fastify.register(locationUpdateRoute, { prefix: '/user' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
  });

  describe('successful requests', () => {
    it('should accept valid location update with all fields', async () => {
      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: 45.5231,
        lon: -122.6765,
        timestamp: Date.now(),
        metadata: { deviceId: 'test-device', accuracy: 10.5 },
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual({
        success: true,
        message: 'Location update queued for processing',
      });
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
      expect(mockService.processLocationUpdate).toHaveBeenCalledWith(
        payload,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
        }),
      );
    });

    it('should accept location update without timestamp (server generates)', async () => {
      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: 45.5231,
        lon: -122.6765,
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
      expect(mockService.processLocationUpdate).toHaveBeenCalledWith(
        payload,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
        }),
      );
    });

    it('should accept location update without metadata', async () => {
      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: 45.5231,
        lon: -122.6765,
        timestamp: Date.now(),
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should accept location at boundary coordinates', async () => {
      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: -90,
        lon: 180,
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });
  });

  describe('authorization', () => {
    it('should reject when userId does not match authenticated user (invalid format)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: 'different-user-id-123',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      // TypeBox validation fails first (invalid UUID format) before reaching service
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject when userId does not match authenticated user (valid format)', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(
        new ForbiddenError('Users can only submit their own location'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '450e8400-e29b-41d4-a716-446655440000', // Different valid UUID
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      // ForbiddenError thrown by service, converted to 403 by error handler
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        error: 'Forbidden',
        message: 'Users can only submit their own location',
      });
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });
  });

  describe('validation errors', () => {
    it('should reject invalid latitude (too low)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: -90.0001,
          lon: -122.6765,
        },
      });

      // Schema validation rejects before reaching service
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject invalid latitude (too high)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 90.0001,
          lon: -122.6765,
        },
      });

      // Schema validation rejects before reaching service
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject invalid longitude (too low)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -180.0001,
        },
      });

      // Schema validation rejects before reaching service
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject invalid longitude (too high)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: 180.0001,
        },
      });

      // Schema validation rejects before reaching service
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject timestamp too far in the future', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(
        new BadValueError('Timestamp cannot be more than 5 minutes in the future'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: Date.now() + 1000 * 60 * 10, // 10 minutes in future
        },
      });

      // BadValueError from service becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should reject timestamp too far in the past', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(
        new BadValueError('Timestamp cannot be more than 24 hours in the past'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: Date.now() - 1000 * 60 * 60 * 25, // 25 hours ago
        },
      });

      // BadValueError from service becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should reject missing userId', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject missing lat', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject missing lon', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject invalid userId format', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: 'invalid-uuid',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject null timestamp', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(
        new BadValueError('Timestamp must be a valid number'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: null,
        },
      });

      // BadValueError from service becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });
  });

  describe('publisher failures', () => {
    it('should return 500 when service throws unexpected error', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(
        new Error('Event Hub connection failed'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should return 500 when service times out', async () => {
      mockService.processLocationUpdate.mockRejectedValueOnce(new Error('Timeout'));

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });
  });

  describe('metadata handling', () => {
    it('should accept metadata and pass it to service', async () => {
      const metadata = {
        deviceId: 'device-123',
        appVersion: '2.0.0',
        platform: 'iOS',
      };

      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: 45.5231,
        lon: -122.6765,
        timestamp: Date.now(),
        metadata,
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
      expect(mockService.processLocationUpdate).toHaveBeenCalledWith(payload, expect.any(Object));
    });

    it('should accept metadata with various data types', async () => {
      const metadata = {
        accuracy: 10.5,
        altitude: 100,
        speed: 5.2,
        heading: 270,
        batteryLevel: 0.85,
        isCharging: true,
        deviceId: 'abc-123',
      };

      const payload = {
        userId: '550e8400-e29b-41d4-a716-446655440000',
        lat: 45.5231,
        lon: -122.6765,
        metadata,
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload,
      });

      expect(response.statusCode).toBe(202);
      expect(mockService.processLocationUpdate).toHaveBeenCalledOnce();
    });
  });
});
