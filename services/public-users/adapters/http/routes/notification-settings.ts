import { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformNotificationSettingToDTO } from '@app/dtos/notification-setting';
import { getAuthenticatedOtpUser } from '@intterra/http/middleware/custom-auth-middleware';

const notificationSettingsRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { notificationSettingsService } = fastify.diContainer;

  fastify.get<{
    Headers: { userPayload: { userId: string } };
  } & { userPayload: { userId: string } }>(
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
              createdAt: Type.String({ format: 'date-time' }),
              updatedAt: Type.String({ format: 'date-time' }),
            })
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
    }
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
          }),
        },
      },
    },
    async (request, reply) => {
      const { enabled, notificationSettingId } = request.body;

      await notificationSettingsService.updateNotificationSetting(new UUID(notificationSettingId), enabled);
      return reply.send({ success: true });
    }
  );
};

export default notificationSettingsRoutes;
