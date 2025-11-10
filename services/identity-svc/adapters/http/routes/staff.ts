import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import {
  getAuthenticatedUser,
  errorResponseSchemas,
  createEntitySchema,
  describeResource,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { transformStaffToDTO, transformTenantStaffToDTO, transformUserTenantListResponseToDTO } from '@app/dtos';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { CreateTenantStaffPayload } from '@domain/interfaces/staff-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantListQuery, TenantListSort } from '@domain/interfaces';
import type { QueryOptions } from '@intterra/http/filters/filter';
import { QueryBuilder } from '@intterra/http/filters/filter';

//=== SCHEMAS ===
export const createStaffSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  tenantIds: Type.Optional(Type.Union([Type.Array(Type.String({ format: 'uuid' }))])),
  selectAll: Type.Boolean(),
});

const roleSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Optional(Type.String()),
});

const tenantSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  email: Type.Optional(Type.String()),
});

const userAttributes = Type.Object({
  authId: Type.String({ format: 'uuid' }),
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Boolean(),
});

const baseUserSchema = createEntitySchema(userAttributes);
const userSchema = Type.Object({
  ...baseUserSchema.properties,
  roles: Type.Array(roleSchema),
  tenants: Type.Array(tenantSchema),
});

export const assignTenantSchema = Type.Object({
  selectAll: Type.Boolean(),
  tenantIds: Type.Array(Type.String({ format: 'uuid' })),
});

export const assignTenantParamsSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
});

// Schema for staff tenants query (userId comes from path param, not query)
const staffTenantsQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
  // Filters
  isActive: Type.Optional(Type.Boolean()),
  // Search
  search: Type.Optional(Type.String({ minLength: 1 })),
  // Sorting
  sortBy: Type.Optional(Type.String({ enum: ['createdAt'] })),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});

// User tenant list item schema (without modules)
const userTenantListItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  attributes: Type.Object({
    name: Type.String(),
    contactEmail: Type.String({ format: 'email' }),
    contactNumber: Type.Union([Type.String(), Type.Null()]),
    address: Type.Union([Type.String(), Type.Null()]),
    isActive: Type.Boolean(),
    isPublic: Type.Boolean(),
  }),
});

const userTenantListResponseSchema = Type.Object({
  tenants: Type.Array(userTenantListItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
  }),
});

const staffTenantAttributes = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const baseStaffTenantSchema = createEntitySchema(staffTenantAttributes);

export const staffTenantSchema = Type.Object({
  ...baseStaffTenantSchema.properties,
});

//*****************************Routes start from here************ */
const staffRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // const { entraUserService, staffService } = fastify.diContainer;
  const { staffService, tenantService } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createStaffSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Add a new staff user',
        tags: ['Staff'],
        body: createStaffSchema,
        response: {
          201: userSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'staff:create',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'staff:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;

      const userPayload = getAuthenticatedUser(req);
      const { principal } = req;
      const user = await staffService.createStaff(
        {
          email: payload.email,
          selectAll: payload.selectAll,
          createdBy: new UUID(userPayload.userId.attributes.value),
          updatedBy: new UUID(userPayload.userId.attributes.value),
          ...(payload.roleIds !== undefined ? { roleIds: payload.roleIds.map(id => new UUID(id)) } : {}),
          ...(payload.tenantIds !== undefined && payload.tenantIds.length > 0
            ? { tenantIds: payload.tenantIds.map(id => new UUID(id)) }
            : {}),
        },
        principal,
      );

      return reply.status(201).send(transformStaffToDTO(user));
    },
  );

  // assign tenants to staff
  fastify.put<{
    Params: Static<typeof assignTenantParamsSchema>;
    Body: Static<typeof assignTenantSchema>;
    Reply: Static<typeof staffTenantSchema>[];
  }>(
    '/:userId/tenant',
    {
      schema: {
        summary: 'Replace staff tenant assignments',
        description:
          "Replaces the staff user's tenant assignments to exactly match the requested set. If selectAll is true, the user is assigned to all tenants except their default tenant. If selectAll is false or omitted, tenantIds must be a non-empty array and the final assignments will exactly match that set (the default tenant is always excluded). The operation is idempotent and uses a replace semantics (delete those not in the set, then upsert the rest).",
        tags: ['Staff'],
        security: [{ bearerAuth: [] }],
        params: assignTenantParamsSchema,
        body: assignTenantSchema,
        response: {
          200: Type.Array(staffTenantSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenant-staff:update',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'user', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const {
        principal,
        params: { userId },
        body,
      } = req;

      const payload = {
        userId: new UUID(userId),
        tenantIds: body.tenantIds.map(id => new UUID(id)),
        selectAll: body.selectAll,
      };
      const result = await staffService.assignTenantsToStaff(payload as CreateTenantStaffPayload, principal);
      return reply.status(200).send(result.map(transformTenantStaffToDTO));
    },
  );

  // Get tenants for a specific staff user
  fastify.get<{
    Params: Static<typeof assignTenantParamsSchema>;
    Querystring: Static<typeof staffTenantsQuerySchema>;
    Reply: Static<typeof userTenantListResponseSchema>;
  }>(
    '/:userId/tenants',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get tenants for a staff user',
        description:
          'Retrieves the list of tenants assigned to a specific staff user with pagination, filtering, and search support.',
        tags: ['Staff'],
        security: [{ bearerAuth: [] }],
        params: assignTenantParamsSchema,
        querystring: staffTenantsQuerySchema,
        response: {
          200: userTenantListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenants:read',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'tenants', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async req => {
      const { principal, params } = req;
      const queryParams = req.query as QueryOptions & { search?: string };

      const queryBuilder = new QueryBuilder({
        allowedSortFields: ['createdAt'],
        allowedFilterFields: ['isActive'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });
      const processedQuery = queryBuilder.build(queryParams);

      // Build the query with search parameter
      const query: TenantListQuery = {
        pagination: processedQuery.pagination,
        filters: {
          ...processedQuery.filters,
          ...(queryParams.search != null && queryParams.search.trim() !== '' && { search: queryParams.search }),
        },
      };

      // Handle sorting: if sortDir is provided but sortBy is not, default to 'createdAt'
      if (processedQuery.sort) {
        query.sort = {
          field: processedQuery.sort.field as TenantListSort['field'],
          direction: processedQuery.sort.direction,
        };
      } else if (queryParams.sortDir !== undefined && queryParams.sortDir !== null) {
        // sortDir provided without sortBy, default to createdAt
        query.sort = {
          field: 'createdAt',
          direction: queryParams.sortDir,
        };
      }

      // Get tenants for specific user
      const response = await tenantService.getTenantsByUserId(new UUID(params.userId), query, principal);

      return transformUserTenantListResponseToDTO(response);
    },
  );
};

export default staffRoutes;
