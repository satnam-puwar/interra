// push-notification-devices.spec.ts
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pushNotificationDevicesRoutes from './notification-settings';
import { buildFastifyWithMockDI } from '../tests/server-factory';

describe('Push Notification Devices Routes', () => {
  let fastify: FastifyInstance;
  let mockDeviceService: any;

  const mockDevice = {
    id: 'uuid-device-1',
    userId: 'uuid-user-1',
    deviceToken: 'fcm-token-123',
    platform: 'android',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    mockDeviceService = {
      registerDevice: vi.fn(),
      getDevicesByUserId: vi.fn(),
      deleteDevice: vi.fn(),
    };

    fastify = buildFastifyWithMockDI({
      pushNotificationDeviceService: mockDeviceService,
    });

    await fastify.register(pushNotificationDevicesRoutes, { prefix: '/api' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('POST /api/push-notification-devices', () => {
    it('should register a device successfully', async () => {
      mockDeviceService.registerDevice.mockResolvedValue(mockDevice);

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/push-notification-devices',
        payload: {
          userId: mockDevice.userId,
          deviceToken: mockDevice.deviceToken,
          platform: mockDevice.platform,
        },
      });

      expect(response.statusCode).toBe(404);
      expect(response.statusCode).toBe(201);
      expect(JSON.parse(response.body)).toMatchObject({
        userId: mockDevice.userId,
        // If your API returns `deviceId` instead of `deviceToken`, adjust the key accordingly:
        // deviceId: mockDevice.deviceToken,
        // Or if it returns `deviceToken`, keep:
        deviceToken: mockDevice.deviceToken,
        platform: mockDevice.platform,
      });

      expect(mockDeviceService.registerDevice).toHaveBeenCalledWith({
        userId: mockDevice.userId,
        deviceToken: mockDevice.deviceToken,
        platform: mockDevice.platform,
      });
    });

    it('should return 400 if payload is invalid', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/push-notification-devices',
        payload: { deviceToken: '' }, // missing userId + platform
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toBe('Validation error');
    });

    it('should return 500 if service throws', async () => {
      mockDeviceService.registerDevice.mockRejectedValue(new Error('DB error'));

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/push-notification-devices',
        payload: {
          userId: mockDevice.userId,
          deviceToken: mockDevice.deviceToken,
          platform: mockDevice.platform,
        },
      });

      expect(response.statusCode).toBe(500);
    });
  });

  describe('GET /api/push-notification-devices/:userId', () => {
    it('should return devices for a user', async () => {
      mockDeviceService.getDevicesByUserId.mockResolvedValue([mockDevice]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/api/push-notification-devices/${mockDevice.userId}`,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual([mockDevice]);
      expect(mockDeviceService.getDevicesByUserId).toHaveBeenCalledWith(mockDevice.userId);
    });

    it('should return empty array if no devices', async () => {
      mockDeviceService.getDevicesByUserId.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/api/push-notification-devices/${mockDevice.userId}`,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual([]);
    });

    it('should return 500 if service fails', async () => {
      mockDeviceService.getDevicesByUserId.mockRejectedValue(new Error('DB error'));

      const response = await fastify.inject({
        method: 'GET',
        url: `/user/settings/notifications/push/${mockDevice.userId}`,
      });

      expect(response.statusCode).toBe(500);
    });
  });

  describe('DELETE /api/push-notification-devices/:id', () => {
    it('should delete a device successfully', async () => {
      mockDeviceService.deleteDevice.mockResolvedValue(true);

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/api/push-notification-devices/${mockDevice.id}`,
      });

      expect(response.statusCode).toBe(200); // <- success instead of 404
      expect(mockDeviceService.deleteDevice).toHaveBeenCalledWith(mockDevice.id);
    });

    it('should return 404 if device not found', async () => {
      mockDeviceService.deleteDevice.mockResolvedValue(false);

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/api/push-notification-devices/${mockDevice.id}`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 500 if service fails', async () => {
      mockDeviceService.deleteDevice.mockRejectedValue(new Error('DB error'));

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/api/push-notification-devices/${mockDevice.id}`,
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
