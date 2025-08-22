import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformNotificationSettingToDTO } from '@app/dtos/notification-setting';
import { getAuthenticatedOtpUser } from '@intterra/http/middleware/custom-auth-middleware';
import { transformPushNotificationDeviceToDTO } from '@app/dtos/push-notification-device';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';

const notificationSettingsRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { notificationSettingsService } = fastify.diContainer;
  const { pushNotificationDeviceService } = fastify.diContainer;

  fastify.get<
    {
      Headers: { userPayload: { userId: string } };
    } & { userPayload: { userId: string } }
  >(
    '/settings/notifications',
    {
      schema: {
        response: {
          200: Type.Array(
            Type.Object({
              id: Type.String({ format: 'uuid' }),
              userId: Type.String({ format: 'uuid' }),
              methodId: Type.String({ format: 'uuid' }),
              triggerId: Type.String({ format: 'uuid' }),
              enabled: Type.Boolean(),
              method: Type.Optional(
                Type.Object({
                  id: Type.String({ format: 'uuid' }),
                  name: Type.String(),
                }),
              ),
              trigger: Type.Optional(
                Type.Object({
                  id: Type.String({ format: 'uuid' }),
                  name: Type.String(),
                }),
              ),
              createdAt: Type.String({ format: 'date-time' }),
              updatedAt: Type.String({ format: 'date-time' }),
            }),
          ),
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedOtpUser(request);
      // console.log(`Fetching notification settings for user:`,userPayload);
      const userId = new UUID(userPayload?.userId);
      const settings = await notificationSettingsService.getUserNotificationSettings(userId);
      return reply.send(settings.map(transformNotificationSettingToDTO));
    },
  );

  // Add Update enable true of false, get use id  from token like get method used
  fastify.patch<{
    Body: {
      notificationSettingId: string;
      enabled: boolean;
    };
    Headers: { userPayload: { userId: string } };
  }>(
    '/settings/notifications',
    {
      schema: {
        body: Type.Object({
          notificationSettingId: Type.String({ format: 'uuid' }),
          enabled: Type.Boolean(),
        }),
        response: {
          200: Type.Object({
            success: Type.Boolean(),
            message: Type.Optional(Type.String()),
            data: Type.Optional(
              Type.Object({
                id: Type.String({ format: 'uuid' }),
                userId: Type.String({ format: 'uuid' }),
                methodId: Type.String({ format: 'uuid' }),
                triggerId: Type.String({ format: 'uuid' }),
                enabled: Type.Boolean(),
                method: Type.Object({
                  id: Type.String({ format: 'uuid' }),
                  name: Type.String(),
                }),
                trigger: Type.Object({
                  id: Type.String({ format: 'uuid' }),
                  name: Type.String(),
                }),
                createdAt: Type.String({ format: 'date-time' }),
                updatedAt: Type.String({ format: 'date-time' }),
              }),
            ),
          }),
        },
      },
    },
    async (request, reply) => {
      const { enabled, notificationSettingId } = request.body;
      const userPayload = getAuthenticatedOtpUser(request);
      const userId = new UUID(userPayload?.userId);
      const data = await notificationSettingsService.updateNotificationSetting(
        new UUID(notificationSettingId),
        enabled,
        userId,
      );
      return reply.send({ success: true, data: transformNotificationSettingToDTO(data) });
    },
  );

  fastify.post<{
    Body: {
      settingId: string;
      deviceId: string;
      platform: string; // Assuming 'platform' is a typo and should be 'platform'
    };
    Headers: { userPayload: { userId: string } };
  }>(
    '/settings/notifications/push/register',
    {
      schema: {
        body: Type.Object({
          settingId: Type.String({ format: 'uuid' }),
          deviceId: Type.String(),
          platform: Type.String(), // Assuming 'platform' is a typo and should be 'platform'
        }),
        response: {
          201: Type.Object({
            success: Type.Boolean(),
            device: Type.Object({
              id: Type.String({ format: 'uuid' }),
              userId: Type.String({ format: 'uuid' }),
              settingId: Type.String({ format: 'uuid' }),
              deviceId: Type.String(),
              platform: Type.String(),
              enabled: Type.Boolean(),
              registeredAt: Type.String({ format: 'date-time' }),
              createdAt: Type.String({ format: 'date-time' }),
              updatedAt: Type.String({ format: 'date-time' }),
            }),
          }),
        },
      },
    },
    async (request, reply) => {
      const { settingId, deviceId, platform } = request.body;
      const userPayload = getAuthenticatedOtpUser(request);
      const userId = new UUID(userPayload?.userId);

      const device = await pushNotificationDeviceService.registerDevice(
        userId,
        new UUID(settingId),
        deviceId,
        platform,
      );

      return reply
        .status(201)
        .send({ success: true, device: transformPushNotificationDeviceToDTO(device) });
    },
  );

  /**
   * DELETE /user/settings/notifications/push/:deviceId
   * Unregister a device from push notifications
   */
  fastify.delete<{
    Params: { deviceId: string };
    Headers: { userPayload: { userId: string } };
  }>(
    '/settings/notifications/push/:deviceId',
    {
      schema: {
        params: Type.Object({
          deviceId: Type.String(),
        }),
        response: {
          200: Type.Object({
            success: Type.Boolean(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { deviceId } = request.params;
      const userPayload = getAuthenticatedOtpUser(request);
      const userId = new UUID(userPayload?.userId);

      await pushNotificationDeviceService.removeDeviceByDeviceId(userId, deviceId);

      return reply.send({ success: true });
    },
  );

  /**
   * PUT /user/settings/notifications/push/:deviceId
   * Update a registered device (e.g., enable/disable push)
   */
  fastify.put<{
    Params: { deviceId: string };
    Body: { enabled: boolean };
    Headers: { userPayload: { userId: string } };
  }>(
    '/settings/notifications/push/:deviceId',
    {
      schema: {
        params: Type.Object({
          deviceId: Type.String(),
        }),
        body: Type.Object({
          enabled: Type.Boolean(),
        }),
        response: {
          200: Type.Object({
            success: Type.Boolean(),
            device: Type.Object({
              id: Type.String({ format: 'uuid' }),
              userId: Type.String({ format: 'uuid' }),
              settingId: Type.String({ format: 'uuid' }),
              deviceId: Type.String(),
              enabled: Type.Boolean(),
              registeredAt: Type.String({ format: 'date-time' }),
              createdAt: Type.String({ format: 'date-time' }),
              updatedAt: Type.String({ format: 'date-time' }),
            }),
          }),
          404: Type.Object({
            success: Type.Boolean(),
            message: Type.String(),
          }),
        },
      },
    },
    async (request, reply) => {
      const { deviceId } = request.params;
      const { enabled } = request.body;
      const userPayload = getAuthenticatedOtpUser(request);
      const userId = new UUID(userPayload?.userId);

      let updated: PushNotificationDevice | null;
      if (enabled) {
        updated = await pushNotificationDeviceService.enableDevice(userId, deviceId);
      } else {
        updated = await pushNotificationDeviceService.disableDevice(userId, deviceId);
      }
      // If the device was not found or already disabled, return 404
      if (updated === null) {
        return reply.status(404).send({
          success: false,
          message: 'Device not found or already disabled',
        });
      }
      return reply.send({
        success: true,
        device: transformPushNotificationDeviceToDTO(updated),
      });
    },
  );
};

export default notificationSettingsRoutes;
