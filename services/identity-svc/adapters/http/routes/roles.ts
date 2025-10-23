import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { createEntitySchema, errorResponseSchemas } from '@intterra/http';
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

type RoleWithPermissions = Static<typeof roleWithPermissionsSchema>;

function transformRoleWithPermissionsToDTO(input: {
  role: Role;
  permissions: PermissionAttributes[];
}): RoleWithPermissions {
  const dto = transformRoleToDTO(input.role);
  return {
    ...dto,
    permissions: input.permissions.map(p => ({
      id: p.id.attributes.value,
      name: p.name,
      description: p.description,
      isActive: p.isActive,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
      updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
      createdBy: p.createdBy.attributes.value,
      updatedBy: p.updatedBy.attributes.value,
    })),
  } as RoleWithPermissions;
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
        principal,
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
          200: roleWithPermissionsSchema, // Always use the fuller schema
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
      const { include } = request.query;

      const result = await roleService.getRoleById(
        tenantId,
        new UUID(id),
        principal,
        include ? { include } : undefined,
      );
      if (result === null) {
        throw new NotFoundError(`Role with id ${id} not found`);
      }

      if (result.permissions.length > 0) {
        const response = transformRoleWithPermissionsToDTO(result);
        return reply.code(200).send(response);
      }

      // Return role without permissions (empty array)
      const responseWithoutPermissions = {
        ...transformRoleToDTO(result.role),
        permissions: [],
      };
      return reply.code(200).send(responseWithoutPermissions);
    },
  );
};

export default roleRoutes;
