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
import { transformUserToDTO, transformTenantStaffToDTO, transformUserTenantListResponseToDTO } from '@app/dtos';
import { NotFoundError } from '@intterra/errors';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { CreateStaffRequest, CreateTenantStaffPayload } from '@domain/interfaces/staff-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantListQuery, TenantListSort } from '@domain/interfaces';
import type { QueryOptions } from '@intterra/http/filters/filter';
import { QueryBuilder } from '@intterra/http/filters/filter';

//=== SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  password: Type.String({ minLength: 8 }), // optional: enforce tenant password policy
  tenantId: Type.String({ format: 'uuid' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

export const updateUserSchema = Type.Object({
  firstName: Type.Optional(Type.String()),
  middleName: Type.Optional(Type.String()),
  lastName: Type.Optional(Type.String()),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean()),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

const roleSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

const groupSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

const userAttributes = Type.Object({
  authId: Type.String({ format: 'uuid' }),
  firstName: Type.String(),
  middleName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});

const baseUserSchema = createEntitySchema(userAttributes);
const userSchema = Type.Object({
  ...baseUserSchema.properties,
  roles: Type.Array(roleSchema),
  groups: Type.Array(groupSchema),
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
  const { entraUserService, staffService, tenantService } = fastify.diContainer;
  // create user route
  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      schema: {
        body: createUserSchema,
        response: {
          201: userSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;
      const userPayload = getAuthenticatedUser(req);
      // #region Check Email exist in Entra
      const entraLookup = await entraUserService.checkUserExists(payload.email);
      if (
        entraLookup.exists === false ||
        entraLookup.id === null ||
        entraLookup.id === undefined ||
        entraLookup.id.trim() === ''
      ) {
        throw new NotFoundError(
          `User with email ${payload.email} not found in Microsoft Entra ID or missing external ID`,
        );
      }
      const authId = entraLookup.id;

      const createStaffRequest: CreateStaffRequest = {
        authId,
        tenantId: new UUID(payload.tenantId),
        firstName: payload.firstName,
        password: payload.password,
        lastName: payload.lastName,
        email: payload.email,
        username: payload.username,
        isActive: true,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
      };

      if (Array.isArray(payload.roleIds)) {
        createStaffRequest.roleIds = payload.roleIds.map(id => new UUID(id));
      }
      if (Array.isArray(payload.groupIds)) {
        createStaffRequest.groupIds = payload.groupIds.map(id => new UUID(id));
      }

      if (payload.middleName !== undefined) createStaffRequest.middleName = payload.middleName;
      if (payload.phoneNumber !== undefined) createStaffRequest.phoneNumber = payload.phoneNumber;

      const user = await staffService.createStaff(createStaffRequest);
      return reply.status(201).send(transformUserToDTO(user));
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
