import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { CreateTenantRequestDTO } from '@app/dtos/tenant';
import { NotFoundError } from '@intterra/errors';
import { getAuthenticatedUser } from '@intterra/http';

// === SCHEMAS ===
const createTenantSchema = Type.Object({
  name: Type.String(),
  contactEmail: Type.String({ format: 'email' }),
  contactNumber: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
  modules: Type.Array(Type.String()),
  initialAdmin: Type.Object({
    email: Type.String({ format: 'email' }),
    temporaryPassword: Type.String(),
    username: Type.String(),
    firstName: Type.String(),
    lastName: Type.String()
  })
});

// const updateTenantSchema = Type.Partial(createTenantSchema);

// === ROUTES ===
const tenantRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { tenantService } = fastify.diContainer;

  // === Create Tenant ===
  fastify.post<{
    Body: CreateTenantRequestDTO
  }>('/', {
    schema: {
      body: createTenantSchema,
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      },
    }
  }, async (request, reply) => {
    const userPayload = getAuthenticatedUser(request);

    const result = await tenantService.createTenant({
      ...request.body,
      createdBy: userPayload.userId
    });

    return reply.code(201).send(result);
  });

  // === Get Tenant by ID ===
  fastify.get<{
    Params: { id: string };
  }>('/:id', {
    schema: {
      params: Type.Object({
        id: Type.String()
      }),
      response: {
        200: Type.Any(),
      }
    }
  }, async (request) => {
    const { id } = request.params;
    const tenant = await tenantService.getTenantById(id);

    if (tenant === null) throw new NotFoundError(`Tenant with ID ${id} not found`);

    return tenant;
  });


  fastify.get<{ Params: { id: string } }>('/:id/modules', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' })
      }),
      response: {
        200: Type.Any(), // TODO: Replace with DTO schema
      }
    }
  }, async (request) => {
    return tenantService.getTenantModules(request.params.id);
  });

  // === Activate Tenant ===
  fastify.put<{
    Params: { id: string };
  }>('/:id/activate', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' })
      }),
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      }
    }
  }, async (request, reply) => {
    await tenantService.setTenantStatus(request.params.id, true);
    return reply.code(201).send();
  });

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { id: string };
  }>('/:id/deactivate', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' })
      }),
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      }
    }
  }, async (request, reply) => {
    await tenantService.setTenantStatus(request.params.id, false);
    return reply.code(201).send();
  });

  fastify.put<{
    Params: { id: string, moduleId: string };
  }>('/:id/activate/:moduleId', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
        moduleId: Type.String({ format: 'uuid' })
      }),
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      }
    }
  }, async (request, reply) => {
    await tenantService.setTenantModuleStatus(request.params.id, request.params.moduleId, true);
    return reply.code(201).send();
  });

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { id: string, moduleId: string };
  }>('/:id/deactivate/:moduleId', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
        moduleId: Type.String({ format: 'uuid' })
      }),
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      }
    }
  }, async (request, reply) => {
    await tenantService.setTenantModuleStatus(request.params.id, request.params.moduleId, false);
    return reply.code(201).send();
  });

  fastify.get<{
    Querystring: { search?: string };
  }>('/', async (req, _reply) => {
    const tenants = await tenantService.searchTenantsWithModules(req.query.search ?? '');
    return tenants;
  });
};

export default tenantRoutes;
