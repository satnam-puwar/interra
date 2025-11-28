import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { errorResponseSchemas, describeResource } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import { transformTenantSessionSettingsToDTO } from '@app/dtos/tenant-session-settings';
import { UUID } from '@intterra/shared-domain/value-objects';

const tenantSessionSettingsRequestSchema = Type.Object({
  maxConcurrentSessions: Type.Number({ minimum: 1, description: 'Maximum concurrent sessions allowed' }),
  maxInactivePeriodSeconds: Type.Number({ minimum: 1, description: 'Maximum inactive period in seconds' }),
});

const tenantSessionSettingsResponseSchema = Type.Object({
  maxConcurrentSessions: Type.Number({ minimum: 1, description: 'Maximum concurrent sessions allowed' }),
  maxInactivePeriodSeconds: Type.Number({ minimum: 1, description: 'Maximum inactive period in seconds' }),
});

const tenantParamsSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
});

const tenantSessionSettingsRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { tenantSessionSettingsService } = fastify.diContainer;

  // === Get tenant session settings ===
  fastify.get<{ Params: Static<typeof tenantParamsSchema> }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get Tenant Session Settings',
        description: 'Tenant admin can get session settings for their tenant',
        tags: ['Tenant Session Settings'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: tenantParamsSchema,
        response: {
          200: tenantSessionSettingsResponseSchema,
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
              action: 'tenant-session-settings:get',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'tenant-session-settings:get', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId = new UUID(request.params.tenantId);
      const result = await tenantSessionSettingsService.getTenantSessionSettings(principal, tenantId);
      return reply.code(200).send(transformTenantSessionSettingsToDTO(result));
    },
  );

  // === Update tenant session settings ===
  fastify.put<{ Body: Static<typeof tenantSessionSettingsRequestSchema>; Params: Static<typeof tenantParamsSchema> }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Update Tenant Session Settings',
        description: 'Tenant admin can update session settings for their tenant',
        tags: ['Tenant Session Settings'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: tenantParamsSchema,
        body: tenantSessionSettingsRequestSchema,
        response: {
          200: tenantSessionSettingsResponseSchema,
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
              action: 'tenant-session-settings:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'tenant-session-settings:update', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId = new UUID(request.params.tenantId);
      const result = await tenantSessionSettingsService.setTenantSessionSettings(principal, {
        tenantId,
        ...request.body,
      });
      return reply.code(200).send(transformTenantSessionSettingsToDTO(result));
    },
  );
};

export default tenantSessionSettingsRoutes;
