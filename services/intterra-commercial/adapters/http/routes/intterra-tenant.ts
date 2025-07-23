import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';

import { createAuthMiddleware, getAuthenticatedUser } from '../middleware/auth-middleware';
import type {
  CreateTenantPayload,
  UpdateTenantPayload
} from '@domain/interfaces/intterra-tenant-service';

const authenticate = createAuthMiddleware();

// === SCHEMAS ===
const createTenantSchema = Type.Object({
  name: Type.String(),
  adminEmail: Type.String({ format: 'email' }),
  address: Type.Optional(Type.String()),
  phone: Type.Optional(Type.String()),
  modules: Type.Array(Type.String()),
  description: Type.Optional(Type.String()),
  domain: Type.Optional(Type.String()),
  configurationSettings: Type.Optional(Type.Record(Type.String(), Type.Any())),
  initialAdmin: Type.Optional(
    Type.Object({
      email: Type.String({ format: 'email' }),
      temporaryPassword: Type.String(),
      firstName: Type.Optional(Type.String()),
      lastName: Type.Optional(Type.String()),
    })
  ),
});

const updateTenantSchema = Type.Partial(createTenantSchema);

const intterraTenantRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { tenantService } = fastify.diContainer;

  // === Create Tenant ===
  fastify.post<{
    Body: CreateTenantPayload
  }>('/tenants', {
    preHandler: authenticate,
    schema: {
      body: createTenantSchema,
      response: {
        201: Type.Any(), //  define a TenantDTO later
      },
    }
  }, async (request, reply) => {
    const user = getAuthenticatedUser(request);
    console.log("user===>", user);
    if (typeof user.adminId !== 'string' || user.adminId.trim() === '') {
      throw new Error('Authenticated user must have an adminId to create a tenant.');
    }
    const createdByAdmin = user.adminId;

    console.log("req.body===>", request.body);

    const result = await tenantService.createTenant({
      ...request.body,
      createdByAdmin
    });

    return reply.code(201).send(result);
  });

  // === Get Tenant by ID ===
  fastify.get<{
    Params: { tenantId: string };
  }>('/tenants/:tenantId', {
    preHandler: authenticate,
    schema: {
      params: Type.Object({
        tenantId: Type.String()
      }),
      response: {
        200: Type.Any(),
      }
    }
  }, async (request, _reply) => {
    const result = await tenantService.getTenantById(request.params.tenantId);
    return result;
  });

  // === Update Tenant ===
  fastify.put<{
    Params: { tenantId: string };
    Body: UpdateTenantPayload;
  }>('/tenants/:tenantId', {
    preHandler: authenticate,
    schema: {
      params: Type.Object({ tenantId: Type.String() }),
      body: updateTenantSchema,
      response: {
        200: Type.Any(),
      }
    }
  }, async (request, _reply) => {
    const result = await tenantService.updateTenantById(request.params.tenantId, request.body);
    return result;
  });

  // === Activate Tenant ===
  fastify.put<{
    Params: { tenantId: string };
  }>('/tenants/:tenantId/activate', {
    preHandler: authenticate
  }, async (request, _reply) => {
    return tenantService.activateTenant(request.params.tenantId);
  });

  // === Deactivate Tenant ===
  fastify.put<{
    Params: { tenantId: string };
  }>('/tenants/:tenantId/deactivate', {
    preHandler: authenticate
  }, async (request, _reply) => {
    return tenantService.deactivateTenant(request.params.tenantId);
  });
};

export default intterraTenantRoutes;
