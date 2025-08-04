import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { CreateGroupRequestDTO } from '@app/dtos';
import { getAuthenticatedUser, createEntitySchema, errorResponseSchemas } from '@intterra/http';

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

const groupRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { groupService } = fastify.diContainer;

  // === Create Tenant ===
  fastify.post<{
    Body: CreateGroupRequestDTO
  }>('/', {
    schema: {
      body: createGroupSchema,
      response: {
        200: groupSchema,
        400: errorResponseSchemas[400],
        409: errorResponseSchemas[409]
      },
    }
  }, async (request, reply) => {
    const userPayload = getAuthenticatedUser(request);

    const result = await groupService.createGroup({
      ...request.body,
      createdBy: userPayload.userId,
      tenantId: userPayload.tenantId,
      isActive: true,
    });

    return reply.code(200).send(result);
  });


};

export default groupRoutes;
