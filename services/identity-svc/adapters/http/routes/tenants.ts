import type { CreateTenantRequestDTO } from '@app/dtos/tenant';
import { transformTenantToDTO } from '@app/dtos/tenant';
import type { TenantListQuery, TenantListSort } from '@domain/interfaces';
import { NotFoundError } from '@intterra/errors';
import { createEntitySchema, errorResponseSchemas, getAuthenticatedUser } from '@intterra/http';
import type { QueryOptions } from '@intterra/http/filters/filter';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// === SCHEMAS ===
const tenantAttributes = Type.Object({
  name: Type.String(),
  contactEmail: Type.String({ format: 'email' }),
  contactNumber: Type.Union([Type.String(), Type.Null()]),
  address: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  isPublic: Type.Boolean(),
});

// Define the Tenant schema.
const tenantSchema = createEntitySchema(tenantAttributes);

const tenantListItemSchema = Type.Object({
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
    status: Type.Union([Type.Literal('active'), Type.Literal('inactive')]),
    modules: Type.Array(
      Type.Object({
        id: Type.String({ format: 'uuid' }),
        name: Type.String(),
        description: Type.Union([Type.String(), Type.Null()]),
        isActive: Type.Boolean(),
      }),
    ),
  }),
});

const createTenantSchema = Type.Object({
  name: Type.String(),
  contactEmail: Type.String({ format: 'email' }),
  contactNumber: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
  modules: Type.Array(Type.String({ format: 'uuid' })),
  initialAdmin: Type.Object({
    email: Type.String({ format: 'email' }),
    temporaryPassword: Type.String(),
    username: Type.String(),
    firstName: Type.String(),
    lastName: Type.String(),
    phoneNumber: Type.Optional(Type.String()),
  }),
});

const tenantListQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(Type.Array(Type.Union([Type.Literal('active'), Type.Literal('inactive')]))),

  // Search
  search: Type.Optional(Type.String({ minLength: 1 })),
});

const tenantListResponseSchema = Type.Object({
  tenants: Type.Array(tenantListItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
  }),
});

const moduleItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    name: Type.String(),
    description: Type.Union([Type.String(), Type.Null()]),
    isActive: Type.Boolean(),
  }),
});

const tenantModulesResponseSchema = Type.Array(moduleItemSchema);

// === ROUTES ===
const tenantRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { tenantService } = fastify.diContainer;

  // === Create Tenant ===
  fastify.post<{
    Body: CreateTenantRequestDTO;
  }>(
    '/',
    {
      schema: {
        summary: 'Create a new tenant',
        description: 'Creates a tenant along with its initial admin user and enabled modules.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        body: createTenantSchema,
        response: {
          200: tenantSchema,
          400: errorResponseSchemas[400],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);

      const result = await tenantService.createTenant({
        ...request.body,
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
      });

      return reply.code(200).send(result);
    },
  );

  // === Get Tenant by ID ===
  fastify.get<{
    Params: { id: string };
  }>(
    '/:id',
    {
      schema: {
        summary: 'Get tenant by ID',
        description: 'Returns a tenant with the given ID.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String(),
        }),
        response: {
          200: tenantSchema,
          404: errorResponseSchemas[404],
        },
      },
    },
    async request => {
      const { id } = request.params;
      const tenant = await tenantService.getTenantById(id);

      if (tenant === null) throw new NotFoundError(`Tenant with ID ${id} not found`);

      return transformTenantToDTO(tenant);
    },
  );

  // === Get Tenant Modules ===
  fastify.get<{ Params: { id: string } }>(
    '/:id/modules',
    {
      schema: {
        summary: 'List tenant modules',
        description: 'Returns all modules and activation status for the specified tenant.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: tenantModulesResponseSchema,
          404: errorResponseSchemas[404],
        },
      },
    },
    async request => {
      const modules = await tenantService.getTenantModules(request.params.id);

      // Transform response to match expected schema structure
      const transformedModules = modules.map(module => ({
        id: module.id.attributes.value,
        attributes: {
          name: module.name,
          description: module.description,
          isActive: module.isActive,
        },
      }));

      return transformedModules;
    },
  );

  // === Activate Tenant ===
  fastify.put<{
    Params: { id: string };
  }>(
    '/:id/activate',
    {
      schema: {
        summary: 'Activate tenant',
        description: 'Sets tenant status to active.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          204: Type.Null(),
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      await tenantService.setTenantStatus(
        request.params.id,
        true,
        userPayload.userId.attributes.value,
      );
      reply.code(204).send();
    },
  );

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { id: string };
  }>(
    '/:id/deactivate',
    {
      schema: {
        summary: 'Deactivate tenant',
        description: 'Sets tenant status to inactive.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          204: Type.Null(),
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      await tenantService.setTenantStatus(
        request.params.id,
        false,
        userPayload.userId.attributes.value,
      );
      return reply.code(204).send();
    },
  );

  fastify.put<{
    Params: { id: string; moduleId: string };
  }>(
    '/:id/activate/:moduleId',
    {
      schema: {
        summary: 'Activate tenant module',
        description: 'Enables a module for the specified tenant.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
          moduleId: Type.String({ format: 'uuid' }),
        }),
        response: {
          204: Type.Null(),
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      await tenantService.setTenantModuleStatus(request.params.id, request.params.moduleId, true);
      return reply.code(204).send();
    },
  );

  // === Deactivate Tenant Module ===
  fastify.put<{
    Params: { id: string; moduleId: string };
  }>(
    '/:id/deactivate/:moduleId',
    {
      schema: {
        summary: 'Deactivate tenant module',
        description: 'Disables a module for the specified tenant.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
          moduleId: Type.String({ format: 'uuid' }),
        }),
        response: {
          204: Type.Null(),
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      await tenantService.setTenantModuleStatus(request.params.id, request.params.moduleId, false);
      return reply.code(204).send();
    },
  );

  fastify.get<{
    Querystring: Static<typeof tenantListQuerySchema>;
  }>(
    '/',
    {
      schema: {
        summary: 'Search tenants',
        description: 'Search and list tenants with pagination, filtering by status.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        querystring: tenantListQuerySchema,
        response: {
          200: tenantListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async req => {
      const queryParams: QueryOptions = req.query as QueryOptions;

      const queryBuilder = new QueryBuilder({
        allowedSortFields: ['createdAt', 'updatedAt', 'isActive'],
        allowedFilterFields: ['status'],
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
          ...(queryParams.search != null &&
            queryParams.search.trim() !== '' && { search: queryParams.search }),
        },
      };

      if (processedQuery.sort) {
        query.sort = {
          field: processedQuery.sort.field as TenantListSort['field'],
          direction: processedQuery.sort.direction,
        };
      }

      const response = await tenantService.searchTenantsWithModules(query);

      // Transform response to match expected schema structure
      const transformedResponse = {
        tenants: response.tenants.map(tenant => ({
          id: tenant.id,
          createdAt: tenant.createdAt.toISOString(),
          updatedAt: tenant.updatedAt.toISOString(),
          attributes: {
            name: tenant.name,
            contactEmail: tenant.contactEmail,
            contactNumber: tenant.contactNumber ?? null,
            address: tenant.address ?? null,
            isActive: tenant.isActive,
            isPublic: tenant.isPublic,
            status: tenant.status,
            modules: tenant.modules,
          },
        })),
        pagination: response.pagination,
      };

      return transformedResponse;
    },
  );

  // api to enable/disable is_public flag for a tenant via tenant admin
  fastify.put<{
    Body: { isPublic: boolean };
  }>(
    '/public',
    {
      schema: {
        summary: 'Set tenant public visibility',
        description: 'Enables or disables the public visibility of the current tenant.',
        tags: ['Tenant'],
        security: [{ bearerAuth: [] }],
        body: Type.Object({
          isPublic: Type.Boolean(),
        }),
        response: {
          204: Type.Null(),
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      await tenantService.setTenantPublicStatus(
        userPayload.tenantId.attributes.value,
        request.body.isPublic,
        userPayload.userId.attributes.value,
      );
      return reply.code(204).send();
    },
  );
};

export default tenantRoutes;
