import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import notificationSettingsRoutes from './notification-settings';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { UUID } from '@intterra/shared-domain/value-objects';
vi.mock('@app/utils/getAuthenticatedOtpUser', () => ({
  getAuthenticatedOtpUser: vi.fn().mockReturnValue({ userId: '550e8400-e29b-41d4-a716-446655440000' }),
}));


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

    await fastify.register(notificationSettingsRoutes, {});
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('GET /settings/notifications', () => {
    it('should successfully get user notification settings', async () => {
      mockNotificationSettingsService.getUserNotificationSettings.mockResolvedValue([
        sampleNotificationSetting,
      ]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: testUserId }),
        },
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual([
        {
          id: sampleNotificationSetting.id,
          userId: sampleNotificationSetting.userId,
          methodId: sampleNotificationSetting.methodId,
          triggerId: sampleNotificationSetting.triggerId,
          enabled: sampleNotificationSetting.enabled,
          createdAt: sampleNotificationSetting.createdAt,
          updatedAt: sampleNotificationSetting.updatedAt,
        },
      ]);
      expect(
        mockNotificationSettingsService.getUserNotificationSettings
      ).toHaveBeenCalledWith(expect.any(UUID));
    });

    it('should return 400 for invalid UUID in userPayload', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: 'invalid-uuid' }),
        },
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
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: testUserId }),
        },
      });

      expect(response.statusCode).toBe(500);
    });
  });

  describe('PATCH /settings/notifications', () => {
    it('should successfully update a notification setting', async () => {
      mockNotificationSettingsService.updateNotificationSetting.mockResolvedValue();

      const payload = {
        notificationSettingId: sampleNotificationSetting.id,
        enabled: true,
      };

      const response = await fastify.inject({
        method: 'PATCH',
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: testUserId }),
        },
        payload,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ success: true });
      expect(mockNotificationSettingsService.updateNotificationSetting).toHaveBeenCalledWith(
        expect.any(UUID),
        payload.enabled
      );
    });

    it('should return 400 if notificationSettingId is not a valid UUID', async () => {
      const payload = {
        notificationSettingId: 'invalid-uuid',
        enabled: true,
      };

      const response = await fastify.inject({
        method: 'PATCH',
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: testUserId }),
        },
        payload,
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toContain('Validation error');
    });

    it('should return 500 if service throws an error', async () => {
      mockNotificationSettingsService.updateNotificationSetting.mockRejectedValue(
        new Error('Database error')
      );

      const payload = {
        notificationSettingId: sampleNotificationSetting.id,
        enabled: false,
      };

      const response = await fastify.inject({
        method: 'PATCH',
        url: '/api/settings/notifications',
        headers: {
          userPayload: JSON.stringify({ userId: testUserId }),
        },
        payload,
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
