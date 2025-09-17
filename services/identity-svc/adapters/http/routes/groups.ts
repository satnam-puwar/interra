import {
  transformGroupToDTO,
  type CreateGroupRequestDTO,
  type UpdateGroupRequestDTO,
} from '@app/dtos';
import type { Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import { createEntitySchema, describeResource, errorResponseSchemas } from '@intterra/http';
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

const groupSchema = createEntitySchema(groupAttributes);

const createGroupSchema = Type.Object({
  name: Type.String(),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});

const updateGroupSchema = Type.Object({
  name: Type.Optional(Type.Union([Type.String()])),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

const addUserToGroup = Type.Object({
  userIds: Type.Array(Type.String({ format: 'uuid' })),
});

export const groupMemberAttributes = Type.Object({
  username: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  isActive: Type.Boolean(),
});

export const groupMemberSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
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

const groupRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { groupService } = fastify.diContainer;

  // === Create Group ===
  fastify.post<{
    Body: CreateGroupRequestDTO;
  }>(
    '/',
    {
      schema: {
        summary: 'Create a new group',
        description: 'Creates a new group with the provided details.',
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        body: createGroupSchema,
        response: {
          201: groupSchema,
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
              action: 'group:create',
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
      const result = await groupService.createGroup(
        {
          ...request.body,
          tenantId,
          isActive: true,
        },
        principal,
      );

      return reply.code(201).send(transformGroupToDTO(result));
    },
  );

  // delete group
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    {
      schema: {
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'group:delete',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return { ...describeResource(req, 'group', SERVICE_NAME), id };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const result = await groupService.deleteGroup(new UUID(request.params.id), principal);
      if (result == null) {
        throw new NotFoundError(`Group with id ${request.params.id} not found`);
      }
      return reply.code(200).send(transformGroupToDTO(result));
    },
  );

  // get all groups by within tenant
  fastify.get(
    '/',
    {
      schema: {
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(groupSchema),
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

  // get group by id
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      schema: {
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'group:read',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'group', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      let groupId: UUID;

      try {
        groupId = new UUID(request.params.id);
      } catch {
        throw new BadValueError(`Invalid group ID: ${request.params.id}`);
      }

      const result = await groupService.getGroupById(groupId, principal);

      if (!result) {
        throw new NotFoundError(`Group with id ${request.params.id} not found`);
      }

      return reply.code(200).send(transformGroupToDTO(result));
    },
  );

  // update group
  fastify.patch<{ Params: { id: string }; Body: UpdateGroupRequestDTO }>(
    '/:id',
    {
      schema: {
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        body: updateGroupSchema,
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'group:update',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'group', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      let groupId: UUID;

      try {
        groupId = new UUID(request.params.id);
      } catch {
        throw new BadValueError(`Invalid group ID: ${request.params.id}`);
      }
      const result = await groupService.updateGroup(
        groupId,
        {
          ...request.body,
        },
        principal,
      );
      return reply.code(200).send(transformGroupToDTO(result));
    },
  );

  // Get group members with pagination and optional search
  fastify.get<{
    Params: { groupId: string };
    Query: { search: string; page: number; pageSize: number };
  }>(
    '/:groupId/members',
    {
      schema: {
        summary: 'List members of a group',
        description: 'Get group members with pagination and optional search',
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          groupId: Type.String({ format: 'uuid' }),
        }),
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string', nullable: true },
            page: { type: 'integer', minimum: 1, default: 1 },
            pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
          },
          additionalProperties: false,
        },
        response: {
          200: groupMembersResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'group:read',
              resource: (req: FastifyRequest): Resource => {
                const { groupId } = (req as { params: { groupId: string } }).params;
                return { ...describeResource(req, 'group', SERVICE_NAME), id: groupId };
              },
            },
            {
              action: 'user:read',
              resource: (req: FastifyRequest): Resource => {
                return { ...describeResource(req, 'user', SERVICE_NAME), id: '*' };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { groupId } = request.params;
      const { principal } = request;
      const { search, page, pageSize } = request.query as {
        search?: string;
        page?: number;
        pageSize?: number;
      };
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

      const result = await groupService.getGroupMembers(
        principal,
        tenantId,
        groupUUID,
        search,
        Number(page),
        Number(pageSize),
      );

      if (result.total === 0) {
        return reply.code(200).send({
          members: [],
          pagination: { total: 0, page: page ?? 1, pageSize: pageSize ?? 10 },
        });
      }

      const transformedResponse = {
        members: result.members.map(member => ({
          id: member.id,
          createdAt: member.createdAt,
          updatedAt: member.updatedAt,
          createdBy: member.createdBy,
          updatedBy: member.updatedBy,
          attributes: {
            username: member.username,
            firstName: member.firstName,
            lastName: member.lastName,
            email: member.email,
            isActive: member.isActive,
          },
        })),
        pagination: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
        },
      };
      return reply.code(200).send(transformedResponse);
    },
  );

  // Add users to group
  fastify.post<{
    Params: { groupId: string };
    Body: { userIds: string[] };
  }>(
    '/:groupId/member',
    {
      schema: {
        summary: 'Add users to a group',
        description: 'Add users to a group by providing their user IDs.',
        tags: ['Group'],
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

  // Delete user from group
  fastify.delete<{ Params: { groupId: string; userId: string } }>(
    '/:groupId/members/:userId',
    {
      schema: {
        summary: 'Delete user from a group',
        description: 'Remove a user from a group.',
        tags: ['Group'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          groupId: Type.String({ format: 'uuid' }),
          userId: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: Type.Object({ message: Type.String() }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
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
      const { groupId, userId } = request.params;
      let groupUUID: UUID, userUUID: UUID;
      try {
        groupUUID = new UUID(groupId);
        userUUID = new UUID(userId);
      } catch {
        throw new BadValueError(`Invalid group or user ID.`);
      }

      const { tenantId } = principal;
      if (tenantId === null || tenantId === undefined) {
        throw new BadValueError(`Tenant ID is missing`);
      }
      await groupService.removeUserFromGroup(principal, tenantId, groupUUID, userUUID);
      return reply.code(200).send({ message: 'User removed from group successfully.' });
    },
  );

  // Get members who are not a part of the group with pagination and optional search
  // fastify.get<{
  //   Params: { groupId: string };
  //   Query: { search: string; page: number; pageSize: number };
  // }>(
  //   '/:groupId/non-members',
  //   {
  //     schema: {
  //       summary: 'List members who are not part of this group',
  //       description:
  //         'Get members who are not part of this group with pagination and optional search',
  //       tags: ['Group'],
  //       security: [{ bearerAuth: [] }],
  //       params: Type.Object({
  //         groupId: Type.String({ format: 'uuid' }),
  //       }),
  //       querystring: {
  //         type: 'object',
  //         properties: {
  //           search: { type: 'string', nullable: true },
  //           page: { type: 'integer', minimum: 1, default: 1 },
  //           pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
  //         },
  //         additionalProperties: false,
  //       },
  //       response: {
  //         200: groupMembersResponseSchema,
  //         400: errorResponseSchemas[400],
  //         401: errorResponseSchemas[401],
  //         403: errorResponseSchemas[403],
  //         404: errorResponseSchemas[404],
  //         409: errorResponseSchemas[409],
  //       },
  //     },
  //     config: {
  //       auth: {
  //         requires: [
  //           {
  //             action: 'group:read',
  //             resource: (req: FastifyRequest): Resource => {
  //               const { groupId } = (req as { params: { groupId: string } }).params;
  //               return { ...describeResource(req, 'group', SERVICE_NAME), id: groupId };
  //             },
  //           },
  //           {
  //             action: 'user:read',
  //             resource: (req: FastifyRequest): Resource => {
  //               return { ...describeResource(req, 'user', SERVICE_NAME), id: '*' };
  //             },
  //           },
  //         ],
  //       },
  //     },
  //   },
  //   async (request, reply) => {
  //     const { groupId } = request.params;
  //     const { principal } = request;
  //     const { search, page, pageSize } = request.query as {
  //       search?: string;
  //       page?: number;
  //       pageSize?: number;
  //     };
  //     let groupUUID: UUID;
  //     try {
  //       groupUUID = new UUID(groupId);
  //     } catch {
  //       throw new BadValueError(`Invalid group ID: ${groupId}`);
  //     }

  //     const tenantId =
  //       request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;
  //     if (tenantId === null || tenantId === undefined) {
  //       throw new BadValueError(`Tenant ID is missing`);
  //     }

  //     const result = await groupService.getNonGroupMembers(
  //       principal,
  //       tenantId,
  //       groupUUID,
  //       search,
  //       Number(page),
  //       Number(pageSize),
  //     );

  //     if (result.total === 0) {
  //       return reply.code(200).send({
  //         members: [],
  //         pagination: { total: 0, page: page ?? 1, pageSize: pageSize ?? 10 },
  //       });
  //     }

  //     const transformedResponse = {
  //       members: result.members.map(member => ({
  //         id: member.id,
  //         createdAt: member.createdAt,
  //         updatedAt: member.updatedAt,
  //         createdBy: member.createdBy,
  //         updatedBy: member.updatedBy,
  //         attributes: {
  //           username: member.username,
  //           firstName: member.firstName,
  //           lastName: member.lastName,
  //           email: member.email,
  //           isActive: member.isActive,
  //         },
  //       })),
  //       pagination: {
  //         total: result.total,
  //         page: result.page,
  //         pageSize: result.pageSize,
  //       },
  //     };
  //     return reply.code(200).send(transformedResponse);
  //   },
  // );
};

export default groupRoutes;
