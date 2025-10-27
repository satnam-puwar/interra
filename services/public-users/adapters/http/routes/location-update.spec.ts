import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import locationUpdateRoute from './location-update';
import { UUID } from '@intterra/shared-domain/value-objects';
import { errorHandlerPlugin, DEFAULT_UUID } from '@intterra/http';

describe('POST /location-update', () => {
  let fastify: FastifyInstance;
  const mockPublisher = {
    checkConnection: vi.fn(),
    warmup: vi.fn(),
    publishLocationUpdate: vi.fn(),
    close: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockPublisher.checkConnection.mockResolvedValue(undefined);
    mockPublisher.warmup.mockResolvedValue(undefined);
    mockPublisher.publishLocationUpdate.mockResolvedValue(undefined);

    fastify = Fastify();

    // Set custom error handler to convert domain errors to HTTP status codes
    fastify.setErrorHandler(errorHandlerPlugin);

    // Mock DI container with minimal structure
    const diContainer = {
      locationEventPublisher: mockPublisher,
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
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: Date.now(),
          metadata: { deviceId: 'test-device', accuracy: 10.5 },
        },
      });

      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual({
        success: true,
        message: 'Location update queued for processing',
      });
      expect(mockPublisher.publishLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should accept location update without timestamp (server generates)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(202);
      expect(mockPublisher.publishLocationUpdate).toHaveBeenCalledOnce();
      const [[publishedEvent]] = mockPublisher.publishLocationUpdate.mock.calls;
      expect(publishedEvent.timestamp).toBeDefined();
      expect(publishedEvent.metadata.timestampSource).toBe('server');
    });

    it('should accept location update without metadata', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: Date.now(),
        },
      });

      expect(response.statusCode).toBe(202);
      expect(mockPublisher.publishLocationUpdate).toHaveBeenCalledOnce();
    });

    it('should include timestampSource in published event metadata', async () => {
      const clientTimestamp = Date.now();
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: clientTimestamp,
        },
      });

      expect(response.statusCode).toBe(202);
      const [[publishedEvent]] = mockPublisher.publishLocationUpdate.mock.calls;
      expect(publishedEvent.metadata.timestampSource).toBe('client');
      expect(publishedEvent.timestamp).toBe(clientTimestamp);
    });

    it('should accept location at boundary coordinates', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: -90,
          lon: 180,
        },
      });

      expect(response.statusCode).toBe(202);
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

      // TypeBox validation fails first (invalid UUID format) before reaching authz check
      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject when userId does not match authenticated user (valid format)', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '450e8400-e29b-41d4-a716-446655440000', // Different valid UUID
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      // ForbiddenError thrown by route handler
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        error: 'Forbidden',
        message: 'Users can only submit their own location',
      });
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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

      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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

      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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

      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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

      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject timestamp too far in the future', async () => {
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

      // BadValueError from domain entity validation becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject timestamp too far in the past', async () => {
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

      // BadValueError from domain entity validation becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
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
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
    });

    it('should reject null timestamp', async () => {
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

      // BadValueError from domain entity validation becomes 400 via error handler
      expect(response.statusCode).toBe(400);
      expect(mockPublisher.publishLocationUpdate).not.toHaveBeenCalled();
    });
  });

  describe('publisher failures', () => {
    it('should return 502 when Event Hub publish fails', async () => {
      mockPublisher.publishLocationUpdate.mockRejectedValueOnce(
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

      expect(response.statusCode).toBe(502);
      // Route returns custom response format, not error schema
      const body = response.json();
      expect(body).toHaveProperty('success', false);
      expect(body).toHaveProperty('message', 'Failed to publish location update');
    });

    it('should return 502 when Event Hub publish times out', async () => {
      mockPublisher.publishLocationUpdate.mockRejectedValueOnce(new Error('Timeout'));

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
        },
      });

      expect(response.statusCode).toBe(502);
    });
  });

  describe('metadata handling', () => {
    it('should preserve existing metadata and add timestampSource', async () => {
      const metadata = {
        deviceId: 'device-123',
        appVersion: '2.0.0',
        platform: 'iOS',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          timestamp: Date.now(),
          metadata,
        },
      });

      expect(response.statusCode).toBe(202);
      const [[publishedEvent]] = mockPublisher.publishLocationUpdate.mock.calls;
      expect(publishedEvent.metadata).toMatchObject(metadata);
      expect(publishedEvent.metadata.timestampSource).toBeDefined();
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

      const response = await fastify.inject({
        method: 'POST',
        url: '/user/location-update',
        payload: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          lat: 45.5231,
          lon: -122.6765,
          metadata,
        },
      });

      expect(response.statusCode).toBe(202);
    });
  });
});
