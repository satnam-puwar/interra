import {
  transformGroupToDTO,
  type CreateGroupRequestDTO,
  type UpdateGroupRequestDTO,
} from '@app/dtos';
import type { Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';

const groupAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  tenantId: Type.String({ format: 'uuid' }),
  isActive: Type.Optional(Type.Boolean()),
  roleIds: Type.Array(Type.String({ format: 'uuid' })),
});

const groupSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: groupAttributes,
});

const notificationAttributes = Type.Object({
  title: Type.String(),
  message: Type.String(),
  recipient: Type.String({ format: 'uuid' }),
  status: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

const notificationSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: notificationAttributes,
});

const updateNotificationSchema = Type.Object({
  title: Type.Optional(Type.String()),
  message: Type.Optional(Type.String()),
  recipient: Type.Optional(Type.String({ format: 'uuid' })),
  status: Type.Optional(Type.String()),
});

const addUserToGroup = Type.Object({
  userIds: Type.Array(Type.String({ format: 'uuid' })),
});

export const groupMemberAttributes = Type.Object({
  username: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
});

export const groupMemberSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  code: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: groupMemberAttributes,
});

export const groupMembersResponseSchema = Type.Object({
  members: Type.Array(groupMemberSchema),
  pagination: Type.Object({
    total: Type.Number(),
    page: Type.Number(),
    pageSize: Type.Number(),
  }),
});

const notificationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { groupService } = fastify.diContainer;

  // get all groups by within tenant
  fastify.get(
    '/comunications-preferances',
    {
      schema: {
        summary: 'Get comunications preferances',
        description: 'Get the communication preferences for the user.',
        tags: ['notifications'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(notificationSchema),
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
      const tenantId =
        request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;
      const result = await groupService.getGroupsByTenantId(tenantId, principal);
      return reply.code(200).send(result.map(transformGroupToDTO));
    },
  );

  // Add users to group
  fastify.put<{
    Params: { groupId: string };
    Body: { userIds: string[] };
  }>(
    '/comunications-preferances/update',
    {
      schema: {
        summary: 'Update communications preferences',
        description: 'Update the communication preferences for the user.',
        tags: ['groups'],
        security: [{ bearerAuth: [] }],
        body: addUserToGroup,
        params: Type.Object({
          groupId: Type.String({ format: 'uuid' }),
        }),
        response: {
          201: Type.Object({ message: Type.String() }),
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
              action: 'group:update',
              resource: (req: FastifyRequest): Resource => {
                const { groupId } = (req as { params: { groupId: string } }).params;
                return { ...describeResource(req, 'group', SERVICE_NAME), id: groupId };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;

      const { groupId } = request.params;
      const body = request.body as { userIds: string[] };
      let groupUUID: UUID;
      try {
        groupUUID = new UUID(groupId);
      } catch {
        throw new BadValueError(`Invalid group ID: ${groupId}`);
      }

      const { tenantId } = principal;
      if (tenantId === null || tenantId === undefined) {
        throw new BadValueError(`Tenant ID is missing`);
      }
      await groupService.addUsersToGroup(principal, tenantId, groupUUID, body.userIds);
      return reply.code(201).send({ message: 'Users added to group successfully.' });
    },
  );
};

export default notificationRoutes;
