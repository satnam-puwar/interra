import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import type { NotificationPrefsData } from '@domain/interfaces/notification-service';
import { BadValueError } from '@intterra/errors';

const notificationSchema = Type.Object({
  emailEnabled: Type.Boolean(),
  smsEnabled: Type.Boolean(),
  inAppEnabled: Type.Boolean(),
  phoneVerified: Type.Boolean(),
  emailVerified: Type.Boolean(),
  updatedAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdAt: Type.Optional(Type.String({ format: 'date-time' })),
  categories: Type.Array(
    Type.Object({
      categoryId: Type.String({ format: 'uuid' }),
      emailOverride: Type.Union([Type.Boolean(), Type.Null()]),
      smsOverride: Type.Union([Type.Boolean(), Type.Null()]),
      inAppOverride: Type.Union([Type.Boolean(), Type.Null()]),
      createdAt: Type.Optional(Type.String({ format: 'date-time' })),
      updatedAt: Type.Optional(Type.String({ format: 'date-time' })),
    }),
  ),
  primaryEmail: Type.String({ format: 'email' }),
  primaryPhoneNumber: Type.String(),
});

const notificationResponseSchema = Type.Object({
  emailEnabled: Type.Boolean(),
  smsEnabled: Type.Boolean(),
  inAppEnabled: Type.Boolean(),
  phoneVerified: Type.Boolean(),
  emailVerified: Type.Boolean(),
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
  primaryEmail: Type.String({ format: 'email' }),
  primaryPhoneNumber: Type.String(),
});

const notificationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { notificationService } = fastify.diContainer;

  // get notification-preferences
  fastify.get(
    '/notification-preferences',
    {
      schema: {
        summary: 'Get notifications preferences',
        description: 'Get the notifications preferences for the user.',
        tags: ['notification-preferences'],
        security: [{ bearerAuth: [] }],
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
              action: 'group:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'group', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { userId } = principal;

      if (userId === null || userId === undefined) {
        throw new BadValueError(`User ID is missing`);
      }
      const result = await notificationService.getNotificationPreferences(userId);
      return reply.code(200).send(result);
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
              action: 'group:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'group', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { userId } = principal;
      const requestBody = request.body as NotificationPrefsData;

      const result = await notificationService.updateNotificationPreferences(requestBody, userId);
      if (result === null) {
        throw new BadValueError(`Failed to update notification preferences`);
      }
      return reply.code(200).send(result);
    },
  );
};

export default notificationRoutes;
