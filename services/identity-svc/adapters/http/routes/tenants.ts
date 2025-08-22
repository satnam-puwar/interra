import type { CreateTenantRequestDTO } from '@app/dtos/tenant';
import { transformTenantToDTO } from '@app/dtos/tenant';
import { NotFoundError } from '@intterra/errors';
import { createEntitySchema, errorResponseSchemas, getAuthenticatedUser } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// === SCHEMAS ===
const tenantAttributes = Type.Object({
  name: Type.String(),
  contactEmail: Type.String({ format: 'email' }),
  contactNumber: Type.Union([Type.String(), Type.Null()]),
  address: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
});

// Define the Tenant schema.
const tenantSchema = createEntitySchema(tenantAttributes);

// Define the TenantWithModules schema for search results
const tenantWithModulesSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  modules: Type.Array(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      name: Type.String(),
      description: Type.Union([Type.String(), Type.Null()]),
      isActive: Type.Boolean(),
    }),
  ),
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
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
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

  // TODO: Make module an entity
  fastify.get<{ Params: { id: string } }>(
    '/:id/modules',
    {
      schema: {
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: Type.Any(), // TODO: Replace with DTO schema
          404: errorResponseSchemas[404],
        },
      },
    },
    async request => {
      return tenantService.getTenantModules(request.params.id);
    },
  );

  // === Activate Tenant ===
  fastify.put<{
    Params: { id: string };
  }>(
    '/:id/activate',
    {
      schema: {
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
    Querystring: { search?: string };
  }>(
    '/',
    {
      schema: {
        querystring: Type.Object({
          search: Type.Optional(Type.String()),
        }),
        response: {
          200: Type.Array(tenantWithModulesSchema),
        },
      },
    },
    async req => {
      const tenants = await tenantService.searchTenantsWithModules(req.query.search ?? '');
      return tenants;
    },
  );
};

export default tenantRoutes;
