import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/auth-middleware';
import type { CreateTenantPayload } from '@app/dtos/tenant';
import { CommonError } from '@intterra/errors';

// === SCHEMAS ===
const createTenantSchema = Type.Object({
  tenantName: Type.String(),
  contactEmail: Type.String({ format: 'email' }),
  address: Type.Optional(Type.String()),
  phoneNumber: Type.Optional(Type.String()),
  defaultRegion: Type.Optional(Type.String()),
  storageLocation: Type.Optional(Type.String()),
  modules: Type.Array(Type.String()),
  initialAdmin: Type.Optional(
    Type.Object({
      email: Type.String({ format: 'email' }),
      temporaryPassword: Type.String(),
      userName: Type.String(),
      firstName: Type.Optional(Type.String()),
      lastName: Type.Optional(Type.String())
    })
  )
});

// const updateTenantSchema = Type.Partial(createTenantSchema);

// === ROUTES ===
const tenantRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { tenantService } = fastify.diContainer;

  // === Create Tenant ===
  fastify.post<{
    Body: CreateTenantPayload
  }>('/', {
    schema: {
      body: createTenantSchema,
      response: {
        201: Type.Any(), // TODO: Replace with DTO schema
      },
    }
  }, async (request, reply) => {
    const userPayload = getAuthenticatedUser(request);

    if (typeof userPayload.userId?.attributes.value !== 'string') {
      throw new CommonError(`UserId not found`, 404);
    }


    // const createdByAdmin = user.adminId;

    const result = await tenantService.createTenant({
      ...request.body,
      createdBy: userPayload.userId?.attributes.value
    });

    return reply.code(201).send(result);
  });

  // === Get Tenant by ID ===
  fastify.get<{
    Params: { tenantId: string };
  }>('/:tenantId', {
    schema: {
      params: Type.Object({
        tenantId: Type.String()
      }),
      response: {
        200: Type.Any(),
      }
    }
  }, async (request) => {
    // return tenantService.getTenantById(request.params.tenantId);
    const tenant = await tenantService.getTenantById(request.params.tenantId);


    if (!tenant) {
      throw new CommonError(`Tenant with not found`, 404);
    }

    return tenant;

  // if (!tenant) {
  //   return reply.status(404).send({
  //     statusCode: 404,
  //     error: 'Not Found',
  //     message: `Tenant with id ${request.params.tenantId} not found`
  //   });
  // }
  });


  fastify.get<{ Params: { tenantId: string } }>('/:tenantId/modules', {
  }, async (request) => {
    return tenantService.getModulesForTenant(request.params.tenantId);
  });

  // // === Update Tenant ===
  // fastify.put<{
  //   Params: { tenantId: string };
  //   Body: UpdateTenantPayload;
  // }>('/tenants/:tenantId', {
  //   preHandler: authenticate,
  //   schema: {
  //     params: Type.Object({ tenantId: Type.String() }),
  //     body: updateTenantSchema,
  //     response: {
  //       200: Type.Any(),
  //     }
  //   }
  // }, async (request) => {
  //   return tenantService.updateTenantById(request.params.tenantId, request.body);
  // });

  // === Activate Tenant ===
  fastify.put<{
    Params: { tenantId: string };
  }>('/:tenantId/activate', {
  }, async (request) => {
    return tenantService.activateTenant(request.params.tenantId);
  });

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { tenantId: string };
  }>('/:tenantId/deactivate', {
  }, async (request) => {
    return tenantService.deactivateTenant(request.params.tenantId);
  });

  fastify.put<{
    Params: { tenantId: string, moduleId: string };
  }>('/:tenantId/activate/:moduleId', {
  }, async (request) => {
    return tenantService.activateTenantModule(request.params.tenantId, request.params.moduleId);
  });

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { tenantId: string, moduleId: string };
  }>('/:tenantId/deactivate/:moduleId', {
  }, async (request) => {
    return tenantService.deactivateTenantModule(request.params.tenantId, request.params.moduleId);
  });

  fastify.get<{
    Querystring: { search?: string };
  }>('/', async (req, _reply) => {
    const tenants = await tenantService.searchTenantsWithModules(req.query.search ?? '');
    return tenants;
  });

};

export default tenantRoutes;
