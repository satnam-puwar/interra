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
vi.mock('@intterra/http/middleware/auth-middleware', () => ({
  getAuthenticatedUser: (): { userId: string } => ({
    userId: '550e8400-e29b-41d4-a716-446655440000',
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
        createdBy: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440003'),
      },
    );

    notificationSettingsService.getUserNotificationSettings.mockResolvedValue([mockSetting]);

    const res = await fastify.inject({
      method: 'GET',
      url: '/settings/notifications',
    });

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(Array.isArray(json)).toBe(true);
    expect(json[0].enabled).toBe(true);
  });

  it('PATCH /settings/notifications should update enabled state', async () => {
    // 1. FIX TS2739: Create instances of NotificationMethod and NotificationTrigger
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
        method: mockMethod, // Use the created instance
        trigger: mockTrigger, // Use the created instance
      },
      {
        createdBy: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440003'),
      },
    );

    notificationSettingsService.updateNotificationSetting.mockResolvedValue(mockSetting);

    // 2. FIX TS2740: Explicitly type the response to FastifyInjectResponse
    const res = await fastify.inject({
      method: 'PATCH',
      url: '/settings/notifications',
      payload: {
        notificationSettingId: mockSetting.id.attributes.value,
        enabled: true,
      },
      headers: {
        // Your code may require the userPayload to be a stringified JSON
        userPayload: JSON.stringify({ userId: mockSetting.userId.attributes.value }),
      },
    });

    console.log('res.body', res.body);

    // 3. FIX TS2339: The `json()` method is on the `res` object, but it returns a promise.
    // You need to `await` it before accessing its properties.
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
        createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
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
    const json = res.json();
    expect(json.success).toBe(true);
    expect(json.device.deviceId).toBe('device-123');
  });

  it('DELETE /settings/notifications/push/:deviceId should remove device', async () => {
    pushNotificationDeviceService.removeDeviceByDeviceId.mockResolvedValue({ success: true });

    const res = await fastify.inject({
      method: 'DELETE',
      url: '/settings/notifications/push/device-123',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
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
        createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      },
    );
    pushNotificationDeviceService.enableDevice.mockResolvedValue(device);

    const res = await fastify.inject({
      method: 'PUT',
      url: '/settings/notifications/push/device-456',
      payload: { enabled: true },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().device.deviceId).toBe('device-456');
    expect(pushNotificationDeviceService.enableDevice).toHaveBeenCalledTimes(1);
  });
});
