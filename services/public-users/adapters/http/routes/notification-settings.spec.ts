import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import notificationSettingsRoutes from './notification-settings';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Notification Settings Routes', () => {
  let fastify: FastifyInstance;
  let mockNotificationSettingsService: any;

  const testUserId = '550e8400-e29b-41d4-a716-446655440000';
  const testSettingId = '660e8400-e29b-41d4-a716-446655440000';

  const sampleNotificationSetting = {
    id: testSettingId,
    userId: testUserId,
    methodId: '770e8400-e29b-41d4-a716-446655440000',
    triggerId: '880e8400-e29b-41d4-a716-446655440000',
    enabled: true,
    createdAt: '2024-03-14T12:00:00Z',
    updatedAt: '2024-03-14T12:00:00Z'
  };

  beforeEach(async () => {
    mockNotificationSettingsService = {
      getUserNotificationSettings: vi.fn(),
      updateNotificationSetting: vi.fn(),
      createNotificationSetting: vi.fn(),
      deleteNotificationSetting: vi.fn()
    };

    fastify = buildFastifyWithMockDI({
      notificationSettingsService: mockNotificationSettingsService,
    });

    await fastify.register(notificationSettingsRoutes, { prefix: '/api' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('GET /api/users/:userId/notification-settings', () => {
    it('should successfully get user notification settings', async () => {
      mockNotificationSettingsService.getUserNotificationSettings.mockResolvedValue([sampleNotificationSetting]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/api/users/${testUserId}/notification-settings`,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual([sampleNotificationSetting]);
      expect(mockNotificationSettingsService.getUserNotificationSettings).toHaveBeenCalledWith(
        expect.any(UUID)
      );
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/users/invalid-uuid/notification-settings',
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toContain('Validation error');
    });

    it('should handle service errors with 500', async () => {
      mockNotificationSettingsService.getUserNotificationSettings.mockRejectedValue(
        new Error('Database error')
      );

      const response = await fastify.inject({
        method: 'GET',
        url: `/api/users/${testUserId}/notification-settings`,
      });

      expect(response.statusCode).toBe(500);
    });
  });

//   describe('POST /api/users/:userId/notification-settings', () => {
//     const validPayload = {
//       methodId: '770e8400-e29b-41d4-a716-446655440000',
//       triggerId: '880e8400-e29b-41d4-a716-446655440000'
//     };

//     it('should successfully create notification setting', async () => {
//       mockNotificationSettingsService.createNotificationSetting.mockResolvedValue(sampleNotificationSetting);

//       const response = await fastify.inject({
//         method: 'POST',
//         url: `/api/users/${testUserId}/notification-settings`,
//         payload: validPayload,
//       });

//       expect(response.statusCode).toBe(201);
//       expect(JSON.parse(response.body)).toEqual(sampleNotificationSetting);
//     });

//     it('should return 400 for invalid payload', async () => {
//       const response = await fastify.inject({
//         method: 'POST',
//         url: `/api/users/${testUserId}/notification-settings`,
//         payload: { methodId: 'invalid-uuid' },
//       });

//       expect(response.statusCode).toBe(400);
//     });
//   });

//   describe('PATCH /api/notification-settings/:id', () => {
//     it('should successfully update notification setting', async () => {
//       const updatedSetting = { ...sampleNotificationSetting, enabled: false };
//       mockNotificationSettingsService.updateNotificationSetting.mockResolvedValue(updatedSetting);

//       const response = await fastify.inject({
//         method: 'PATCH',
//         url: `/api/notification-settings/${testSettingId}`,
//         payload: { enabled: false },
//       });

//       expect(response.statusCode).toBe(200);
//       expect(JSON.parse(response.body)).toEqual(updatedSetting);
//     });

//     it('should return 404 for non-existent setting', async () => {
//       mockNotificationSettingsService.updateNotificationSetting.mockRejectedValue(
//         new Error('Setting not found')
//       );

//       const response = await fastify.inject({
//         method: 'PATCH',
//         url: `/api/notification-settings/${testSettingId}`,
//         payload: { enabled: false },
//       });

//       expect(response.statusCode).toBe(404);
//     });
//   });

//   describe('DELETE /api/notification-settings/:id', () => {
//     it('should successfully delete notification setting', async () => {
//       mockNotificationSettingsService.deleteNotificationSetting.mockResolvedValue(undefined);

//       const response = await fastify.inject({
//         method: 'DELETE',
//         url: `/api/notification-settings/${testSettingId}`,
//       });

//       expect(response.statusCode).toBe(204);
//     });

//     it('should return 404 for non-existent setting', async () => {
//       mockNotificationSettingsService.deleteNotificationSetting.mockRejectedValue(
//         new Error('Setting not found')
//       );

//       const response = await fastify.inject({
//         method: 'DELETE',
//         url: `/api/notification-settings/${testSettingId}`,
//       });

//       expect(response.statusCode).toBe(404);
//     });
//   });
});
