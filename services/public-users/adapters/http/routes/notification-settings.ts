import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformNotificationSettingToDTO } from '@app/dtos/notification-setting';
import { transformPushNotificationDeviceToDTO } from '@app/dtos/push-notification-device';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { getAuthenticatedUser } from '@intterra/http';

// ----------------------------
// Schemas
// ----------------------------
const notificationSettingSchema = Type.Object({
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
});

const pushNotificationDeviceSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  userId: Type.String({ format: 'uuid' }),
  settingId: Type.String({ format: 'uuid' }),
  deviceId: Type.String(),
  platform: Type.Optional(Type.String()),
  enabled: Type.Boolean(),
  registeredAt: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

// ----------------------------
// Request Body/Params Schemas
// ----------------------------
const updateNotificationSettingBodySchema = Type.Object({
  notificationSettingId: Type.String({ format: 'uuid' }),
  enabled: Type.Boolean(),
});

const registerPushDeviceBodySchema = Type.Object({
  settingId: Type.String({ format: 'uuid' }),
  deviceId: Type.String(),
  platform: Type.String(),
});

const updatePushDeviceParamsSchema = Type.Object({
  deviceId: Type.String(),
});

const updatePushDeviceBodySchema = Type.Object({
  enabled: Type.Boolean(),
});

const unregisterPushDeviceParamsSchema = Type.Object({
  deviceId: Type.String(),
});

// ----------------------------
// Routes
// ----------------------------
const notificationSettingsRoutes: FastifyPluginCallback = (
  fastify: FastifyInstance,
  _opts,
  done,
) => {
  const { notificationSettingsService, pushNotificationDeviceService } = fastify.diContainer;

  /**
   * GET /settings/notifications
   */
  fastify.get(
    '/settings/notifications',
    {
      schema: {
        description: 'Get notification settings for authenticated user',
        tags: ['Notifications'],
        response: { 200: Type.Array(notificationSettingSchema) },
      },
    },
    async (request, reply) => {
      try {
        const userPayload = getAuthenticatedUser(request);
        const userId = new UUID(userPayload.userId.attributes.value);

        const settings = await notificationSettingsService.getUserNotificationSettings(userId);
        return reply.code(200).send(settings.map(transformNotificationSettingToDTO));
      } catch (err) {
        request.log.error(err, 'Error fetching notification settings');
        throw err;
      }
    },
  );

  /**
   * PATCH /settings/notifications
   */
  fastify.patch(
    '/settings/notifications',
    {
      schema: {
        description: 'Update a notification setting (enable/disable)',
        tags: ['Notifications'],
        body: updateNotificationSettingBodySchema,
        response: {
          200: Type.Object({
            success: Type.Boolean(),
            data: Type.Optional(notificationSettingSchema),
          }),
        },
      },
    },
    async (request, reply) => {
      try {
        const { notificationSettingId, enabled } = request.body as {
          notificationSettingId: string;
          enabled: boolean;
        };

        const userPayload = getAuthenticatedUser(request);
        const userId = new UUID(userPayload.userId.attributes.value);

        const updated = await notificationSettingsService.updateNotificationSetting(
          new UUID(notificationSettingId),
          enabled,
          userId,
        );

        return reply.code(200).send({
          success: true,
          data: transformNotificationSettingToDTO(updated),
        });
      } catch (err) {
        request.log.error(err, 'Error updating notification setting');
        throw err;
      }
    },
  );

  /**
   * POST /settings/notifications/push/register
   */
  fastify.post(
    '/settings/notifications/push/register',
    {
      schema: {
        description: 'Register a device for push notifications',
        tags: ['Notifications'],
        body: registerPushDeviceBodySchema,
        response: {
          201: Type.Object({
            success: Type.Boolean(),
            device: pushNotificationDeviceSchema,
          }),
        },
      },
    },
    async (request, reply) => {
      try {
        const { settingId, deviceId, platform } = request.body as {
          settingId: string;
          deviceId: string;
          platform: string;
        };

        const userPayload = getAuthenticatedUser(request);
        const userId = new UUID(userPayload.userId.attributes.value);

        const device = await pushNotificationDeviceService.registerDevice(
          userId,
          new UUID(settingId),
          deviceId,
          platform,
        );

        return reply.code(201).send({
          success: true,
          device: transformPushNotificationDeviceToDTO(device),
        });
      } catch (err) {
        request.log.error(err, 'Error registering push device');
        throw err;
      }
    },
  );

  /**
   * DELETE /settings/notifications/push/:deviceId
   */
  fastify.delete(
    '/settings/notifications/push/:deviceId',
    {
      schema: {
        description: 'Unregister a device from push notifications',
        tags: ['Notifications'],
        params: unregisterPushDeviceParamsSchema,
        response: { 200: Type.Object({ success: Type.Boolean() }) },
      },
    },
    async (request, reply) => {
      try {
        const { deviceId } = request.params as { deviceId: string };
        const userPayload = getAuthenticatedUser(request);
        const userId = new UUID(userPayload.userId.attributes.value);

        await pushNotificationDeviceService.removeDeviceByDeviceId(userId, deviceId);
        return reply.code(200).send({ success: true });
      } catch (err) {
        request.log.error(err, 'Error unregistering push device');
        throw err;
      }
    },
  );

  /**
   * PUT /settings/notifications/push/:deviceId
   */
  fastify.put(
    '/settings/notifications/push/:deviceId',
    {
      schema: {
        description: 'Enable or disable a push notification device',
        tags: ['Notifications'],
        params: updatePushDeviceParamsSchema,
        body: updatePushDeviceBodySchema,
        response: {
          200: Type.Object({
            success: Type.Boolean(),
            device: pushNotificationDeviceSchema,
          }),
          404: Type.Object({
            success: Type.Boolean(),
            message: Type.String(),
          }),
        },
      },
    },
    async (request, reply) => {
      try {
        const { deviceId } = request.params as { deviceId: string };
        const { enabled } = request.body as { enabled: boolean };

        const userPayload = getAuthenticatedUser(request);
        const userId = new UUID(userPayload.userId.attributes.value);

        const updated: PushNotificationDevice | null = enabled
          ? await pushNotificationDeviceService.enableDevice(userId, deviceId)
          : await pushNotificationDeviceService.disableDevice(userId, deviceId);

        if (!updated) {
          return reply.code(404).send({
            success: false,
            message: 'Device not found or already disabled',
          });
        }

        return reply.code(200).send({
          success: true,
          device: transformPushNotificationDeviceToDTO(updated),
        });
      } catch (err) {
        request.log.error(err, 'Error updating push device');
        throw err;
      }
    },
  );

  done();
};

export default notificationSettingsRoutes;
