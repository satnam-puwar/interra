import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import type { NotificationPrefsRequestData } from '@domain/interfaces/notification-service';
import { BadValueError, NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformedResult } from '@app/dtos';

const notificationSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  emailEnabled: Type.Boolean(),
  smsEnabled: Type.Boolean(),
  inAppEnabled: Type.Boolean(),
  categories: Type.Array(
    Type.Object({
      categoryId: Type.String({ format: 'uuid' }),
      emailOverride: Type.Union([Type.Boolean(), Type.Null()]),
      smsOverride: Type.Union([Type.Boolean(), Type.Null()]),
      inAppOverride: Type.Union([Type.Boolean(), Type.Null()]),
    }),
  ),
});

const notificationResponseSchema = Type.Object({
  emailEnabled: Type.Boolean(),
  smsEnabled: Type.Boolean(),
  inAppEnabled: Type.Boolean(),
  categories: Type.Array(
    Type.Object({
      categoryId: Type.String({ format: 'uuid' }),
      categoryName: Type.String(),
      categoryCode: Type.String(),
      severity: Type.String(),
      description: Type.String(),
      emailOverride: Type.Union([Type.Boolean(), Type.Null()]),
      smsOverride: Type.Union([Type.Boolean(), Type.Null()]),
      inAppOverride: Type.Union([Type.Boolean(), Type.Null()]),
    }),
  ),
});

const notificationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { notificationService } = fastify.diContainer;

  // get notification-preferences
  fastify.get<{ Params: { userId: string } }>(
    '/:userId/notification-preferences',
    {
      schema: {
        summary: 'Get notifications preferences',
        description: 'Get the notifications preferences for the user.',
        tags: ['notification-preferences'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({ userId: Type.String({ format: 'uuid' }) }),
        response: {
          200: notificationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'notification-preferences:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'notification-preferences', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { userId } = request.params;
      console.log('userId', userId);

      const result = await notificationService.getNotificationPreferences(
        new UUID(userId),
        principal,
      );
      if (result === null) {
        throw new NotFoundError(`Notification preferences not found`);
      }
      return reply.code(200).send(transformedResult(result));
    },
  );

  // update notification-preferences
  fastify.put(
    '/notification-preferences/update',
    {
      schema: {
        summary: 'Update notifications preferences',
        description: 'Update the notifications preferences for the user.',
        tags: ['notification-preferences'],
        security: [{ bearerAuth: [] }],
        body: notificationSchema,
        response: {
          200: notificationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'notification-preferences:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'notification-preferences', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const requestBody = request.body as NotificationPrefsRequestData;

      const result = await notificationService.updateNotificationPreferences(
        requestBody,
        principal,
      );
      if (result === null) {
        throw new BadValueError(`Failed to update notification preferences`);
      }
      return reply.code(200).send(transformedResult(result));
    },
  );
};

export default notificationRoutes;
