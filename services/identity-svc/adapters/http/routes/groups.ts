import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import {
  transformGroupRoleDTO,
  transformGroupToDTO,
  type CreateGroupRequestDTO,
  type UpdateGroupRequestDTO,
} from '@app/dtos';
import { getAuthenticatedUser, createEntitySchema, errorResponseSchemas } from '@intterra/http';
import { NotFoundError } from '@intterra/errors';

const groupAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  tenantId: Type.String({ format: 'uuid' }),
  isActive: Type.Optional(Type.Boolean()),
});

const groupSchema = createEntitySchema(groupAttributes);

const createGroupSchema = Type.Object({
  name: Type.String(),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});

const updateGroupSchema = Type.Object({
  name: Type.Optional(Type.Union([Type.String()])),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});

const assignRolesToGroupSchema = Type.Object({
  groupId: Type.String({ format: 'uuid' }),
  roleIds: Type.Array(Type.String({ format: 'uuid' })),
});

const groupRoleSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    name: Type.String(),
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
        body: createGroupSchema,
        response: {
          201: groupSchema,
          400: errorResponseSchemas[400],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);

      const result = await groupService.createGroup({
        ...request.body,
        createdBy: userPayload.userId,
        tenantId: userPayload.tenantId,
        isActive: true,
      });

      return reply.code(201).send(transformGroupToDTO(result));
    },
  );

  // delete group
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    {
      schema: {
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);

      const result = await groupService.deleteGroup(request.params.id, userPayload.userId);

      return reply.code(200).send(transformGroupToDTO(result));
    },
  );

  // get all groups by within tenant
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: Type.Array(groupSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const result = await groupService.getGroupsByTenantId(userPayload.tenantId);
      return reply.code(200).send(result.map(transformGroupToDTO));
    },
  );

  // get group by id
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      schema: {
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const result = await groupService.getGroupById(request.params.id);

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
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        body: updateGroupSchema,
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          409: errorResponseSchemas[409],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const result = await groupService.updateGroup(
        request.params.id,
        {
          ...request.body,
        },
        userPayload.userId,
      );
      return reply.code(200).send(transformGroupToDTO(result));
    },
  );

  // assign roles to group
  fastify.post<{ Body: typeof assignRolesToGroupSchema }>(
    '/assign-roles',
    {
      schema: {
        body: assignRolesToGroupSchema,
        response: {
          200: Type.Array(groupRoleSchema),
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const { groupId, roleIds } = request.body;
      const result = await groupService.assignRolesToGroup(groupId, roleIds, userPayload.userId);
      const transformedResult = result.map(transformGroupRoleDTO);

      return reply.code(200).send(transformedResult);
    },
  );
};

export default groupRoutes;
