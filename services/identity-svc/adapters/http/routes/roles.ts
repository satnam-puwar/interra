import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { createEntitySchema, errorResponseSchemas } from '@intterra/http';
import { transformRoleToDTO } from '@app/dtos/role';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';
import type { Principal } from '@intterra/authz';

// Define role attribute schema (parallel to group pattern)
const roleAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  moduleId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const roleSchema = createEntitySchema(roleAttributes);

const permissionAttributesSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
});

const roleWithPermissionsSchema = Type.Intersect([
  roleSchema,
  Type.Object({ permissions: Type.Array(permissionAttributesSchema) }),
]);

function transformPermissionToDTO(
  p: PermissionAttributes,
): Static<typeof permissionAttributesSchema> {
  return {
    id: p.id.attributes.value,
    name: p.name,
    description: p.description,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    createdBy: p.createdBy.attributes.value,
    updatedBy: p.updatedBy.attributes.value,
  };
}
function transformRoleWithPermissionsToDTO(input: {
  role: Role;
  permissions: PermissionAttributes[];
}): object {
  const dto = transformRoleToDTO(input.role);
  return {
    ...dto,
    // permissions: input.permissions,
    permissions: input.permissions.map(transformPermissionToDTO),
  };
}

// Role list query schema (pagination, sorting, filters)
const roleListQuerySchema = Type.Object({
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
  sortBy: Type.Optional(
    Type.Union([
      Type.Literal('name'),
      Type.Literal('createdAt'),
      Type.Literal('updatedAt'),
      Type.Literal('isActive'),
    ]),
  ),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
  isActive: Type.Optional(Type.Boolean()),
  search: Type.Optional(Type.String({ minLength: 1 })),
});

const roleListItemSchema = roleSchema;
const roleListResponseSchema = Type.Object({
  roles: Type.Array(roleListItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
  }),
});

const roleIdQuerySchema = Type.Object({
  include: Type.Optional(Type.Array(Type.String({ enum: ['permissions'] }))),
});

type RoleIdQuery = Static<typeof roleIdQuerySchema>;
type RoleIdParams = { id: string };

const roleRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { roleService } = fastify.diContainer;

  // GET /roles - paginated, filtered, sorted role list
  fastify.get<{ Querystring: Static<typeof roleListQuerySchema> }>(
    '/',
    {
      schema: {
        tags: ['Roles'],
        security: [{ bearerAuth: [] }],
        summary: 'List roles for the tenant',
        description:
          "Retrieves a list of all roles associated with the authenticated user's tenant.",
        querystring: roleListQuerySchema,
        response: {
          200: roleListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId =
        request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;
      const {
        page = 1,
        limit = 20,
        sortBy = 'name',
        sortDir = 'asc',
        isActive,
        search,
      } = request.query;

      const result = await roleService.getRolesPaginated(
        {
          tenantId,
          page,
          limit,
          sortBy,
          sortDir,
          isActive: isActive ?? true,
          search: search ?? '',
        },
        principal as Principal,
      );
      return reply.status(200).send({
        roles: result.roles.map(transformRoleToDTO),
        pagination: result.pagination,
      });
    },
  );
  // GET /roles/:id - get specific role by ID
  fastify.get<{ Params: RoleIdParams; Querystring: RoleIdQuery }>(
    '/:id',
    {
      schema: {
        tags: ['Roles'],
        security: [{ bearerAuth: [] }],
        summary: 'Get role by ID',
        description: 'Retrieves a specific role by its ID.',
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
