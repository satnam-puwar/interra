import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import notificationSettingsRoutes from './notification-settings';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotificationSetting } from '@domain/entities/notification-setting';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { NotificationTrigger } from '@domain/entities/notification-trigger';
import { NotificationMethod } from '@domain/entities/notification-method';

// --- Mock DTO transformers ---
vi.mock('@app/dtos/notification-setting', () => ({
  transformNotificationSettingToDTO: (s: any): any => s,
}));
vi.mock('@app/dtos/push-notification-device', () => ({
  transformPushNotificationDeviceToDTO: (d: any): any => d,
}));
vi.mock('@intterra/http', (): any => ({
  getAuthenticatedUser: () => ({
    userId: { attributes: { value: '550e8400-e29b-41d4-a716-446655440000' } },
  }),
}));

describe('notificationSettingsRoutes', () => {
  let fastify: FastifyInstance;
  let notificationSettingsService: Mocked<any>;
  let pushNotificationDeviceService: Mocked<any>;

  beforeEach(async () => {
    fastify = Fastify();

    // mock services
    notificationSettingsService = {
      getUserNotificationSettings: vi.fn(),
      updateNotificationSetting: vi.fn(),
    };
    pushNotificationDeviceService = {
      registerDevice: vi.fn(),
      removeDeviceByDeviceId: vi.fn(),
      enableDevice: vi.fn(),
      disableDevice: vi.fn(),
    };

    // inject mocks into DI container
    (fastify as any).diContainer = {
      notificationSettingsService,
      pushNotificationDeviceService,
    };

    await fastify.register(notificationSettingsRoutes);
    await fastify.ready();
  });

  it('GET /settings/notifications should return settings', async () => {
    const mockSetting = new NotificationSetting(
      {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        methodId: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        triggerId: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        enabled: true,
      },
      {
        createdBy: new UUID(),
        updatedBy: new UUID(),
      },
    );

    notificationSettingsService.getUserNotificationSettings.mockResolvedValue([mockSetting]);

    const res = await fastify.inject({ method: 'GET', url: '/settings/notifications' });

    expect(res.statusCode).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json)).toBe(true);
    expect(json[0].enabled).toBe(true);
  });

  it('PATCH /settings/notifications should update enabled state', async () => {
    const mockMethod = new NotificationMethod(
      new UUID('550e8400-e29b-41d4-a716-446655440002'),
      'Email',
    );
    const mockTrigger = new NotificationTrigger(
      new UUID('550e8400-e29b-41d4-a716-446655440003'),
      'OnLogin',
    );

    const mockSetting = new NotificationSetting(
      {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        methodId: mockMethod.id,
        triggerId: mockTrigger.id,
        enabled: true,
        method: mockMethod,
        trigger: mockTrigger,
      },
      {
        createdBy: new UUID(),
        updatedBy: new UUID(),
      },
    );

    notificationSettingsService.updateNotificationSetting.mockResolvedValue(mockSetting);

    const res = await fastify.inject({
      method: 'PATCH',
      url: '/settings/notifications',
      payload: {
        notificationSettingId: mockSetting.id.attributes.value,
        enabled: true,
      },
    });

    const json = await res.json();
    expect(res.statusCode).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.method).toBeDefined();
    expect(json.data.trigger).toBeDefined();
  });

  it('POST /settings/notifications/push/register should register device', async () => {
    const device = new PushNotificationDevice(
      {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        settingId: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        deviceId: 'device-123',
        platform: 'web',
        enabled: true,
        registeredAt: new Date(),
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID(),
        updatedBy: new UUID(),
      },
    );
    pushNotificationDeviceService.registerDevice.mockResolvedValue(device);

    const res = await fastify.inject({
      method: 'POST',
      url: '/settings/notifications/push/register',
      payload: {
        settingId: device.settingId.attributes.value,
        deviceId: device.deviceId,
        platform: device.platform,
      },
    });

    expect(res.statusCode).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.device.deviceId).toBe('device-123');
  });

  it('DELETE /settings/notifications/push/:deviceId should remove device', async () => {
    pushNotificationDeviceService.removeDeviceByDeviceId.mockResolvedValue(undefined);

    const res = await fastify.inject({
      method: 'DELETE',
      url: '/settings/notifications/push/device-123',
    });

    expect(res.statusCode).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ success: true });
  });

  it('PUT /settings/notifications/push/:deviceId should enable device', async () => {
    const device = new PushNotificationDevice(
      {
        userId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        settingId: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        deviceId: 'device-456',
        platform: 'web',
        enabled: true,
        registeredAt: new Date(),
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID(),
        updatedBy: new UUID(),
      },
    );
    pushNotificationDeviceService.enableDevice.mockResolvedValue(device);

    const res = await fastify.inject({
      method: 'PUT',
      url: '/settings/notifications/push/device-456',
      payload: { enabled: true },
    });

    expect(res.statusCode).toBe(200);
    const json = await res.json();
    expect(json.device.deviceId).toBe('device-456');
    expect(pushNotificationDeviceService.enableDevice).toHaveBeenCalledTimes(1);
  });

  it('PUT /settings/notifications/push/:deviceId should return 404 if not found', async () => {
    pushNotificationDeviceService.enableDevice.mockResolvedValue(null);

    const res = await fastify.inject({
      method: 'PUT',
      url: '/settings/notifications/push/unknown-device',
      payload: { enabled: true },
    });

    expect(res.statusCode).toBe(404);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.message).toContain('Device not found');
  });
});
