import { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformNotificationSettingToDTO } from '@app/dtos/notification-setting';

const notificationSettingsRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { notificationSettingsService } = fastify.diContainer;

  fastify.get<{
    Params: { userId: string };
  }>(
    '/users/:userId/notification-settings',
    {
      schema: {
        params: Type.Object({
          userId: Type.String({ format: 'uuid' }),
        }),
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
      const userId = new UUID(request.params.userId);
      const settings = await notificationSettingsService.getUserNotificationSettings(userId);
      return reply.send(settings.map(transformNotificationSettingToDTO));
    }
  );

  // Add other routes for CRUD operations...
};

export default notificationSettingsRoutes;
