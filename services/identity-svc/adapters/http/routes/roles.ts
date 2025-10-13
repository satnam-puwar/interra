import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { createEntitySchema, errorResponseSchemas, getAuthenticatedUser } from '@intterra/http';
import { transformRoleToDTO } from '@app/dtos/role';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';

// Define role attribute schema (parallel to group pattern)
const roleAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  moduleId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const roleSchema = createEntitySchema(roleAttributes);

const permissionAttributesSchema = Type.Object({
  id: Type.String(),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  createdAt: Type.String(),
  updatedAt: Type.String(),
  createdBy: Type.String(),
  updatedBy: Type.String(),
});

const roleWithPermissionsSchema = Type.Intersect([
  roleSchema,
  Type.Object({ permissions: Type.Array(permissionAttributesSchema) }),
]);

function transformRoleWithPermissionsToDTO(input: {
  role: Role;
  permissions: PermissionAttributes[];
}): object {
  const dto = transformRoleToDTO(input.role);
  return {
    ...dto,
    permissions: input.permissions,
  };
}

const roleIdQuerySchema = Type.Object({
  include: Type.Optional(Type.Array(Type.String({ enum: ['permissions'] }))),
});

type RoleIdQuery = Static<typeof roleIdQuerySchema>;
type RoleIdParams = { id: string };

const roleRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { roleService } = fastify.diContainer;

  // GET /roles - list roles for tenant
  fastify.get(
    '/',
    {
      schema: {
        summary: 'List roles',
        description: 'List all roles for the current tenant.',
        tags: ['roles'],
        security: [{ bearerAuth: [] }],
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
  fastify.get<{ Params: RoleIdParams; Querystring: RoleIdQuery }>(
    '/:id',
    {
      schema: {
        summary: 'Get role by ID',
        description:
          "Retrieve role details by ID. Include 'permissions' via ?include=permissions to fetch permissions.",
        tags: ['roles'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        querystring: roleIdQuerySchema,
        response: {
          200: { oneOf: [roleSchema, roleWithPermissionsSchema] },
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
      const { id } = request.params;
      const { include } = request.query; // include?: 'permissions'
      const result = await roleService.getRoleById(tenantId, new UUID(id), principal, {
        includePermissions: Boolean(include?.includes('permissions')),
      });
      if (result === null) {
        throw new NotFoundError(`Role with id ${id} not found`);
      }

      if (include?.includes('permissions') ?? false) {
        return reply.code(200).send(transformRoleWithPermissionsToDTO(result));
      }
      return reply.code(200).send(transformRoleToDTO(result.role));
    },
  );
};

export default roleRoutes;
