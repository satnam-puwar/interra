import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { createEntitySchema, errorResponseSchemas, getAuthenticatedUser } from '@intterra/http';
import { transformRoleToDTO } from '@app/dtos/role';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

// Define role attribute schema (parallel to group pattern)
const roleAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  moduleId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const roleSchema = createEntitySchema(roleAttributes);

const roleRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { roleService } = fastify.diContainer;

  // GET /roles - list roles for tenant
  fastify.get(
    '/',
    {
      schema: {
        response: {
          200: Type.Array(roleSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const roles = await roleService.getRolesByTenantId(userPayload.tenantId.attributes.value);
      return reply.code(200).send(roles.map(transformRoleToDTO));
    },
  );
  // GET /roles/:id - get specific role by ID
  fastify.get(
    '/:id',
    {
      schema: {
        tags: ['roles'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: roleSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;

      const tenantId =
        request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;

      const { id } = (request as { params: { id: string } }).params;
      const role = await roleService.getRoleById(tenantId, new UUID(id), principal);

      if (role === null) {
        throw new NotFoundError(`Role with id ${id} not found`);
      }

      return reply.code(200).send(transformRoleToDTO(role));
    },
  );
};

export default roleRoutes;
