import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createIntegrationProfileRequestSchema,
  createIntegrationProfileResponseSchema,
  type CreateIntegrationProfileRequest,
} from '../schemas/integration-profile.schema';

export interface CreateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const createIntegrationProfileRoute: FastifyPluginCallbackTypebox<CreateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Body: CreateIntegrationProfileRequest;
  }>({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      body: createIntegrationProfileRequestSchema,
      response: {
        201: createIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { body } = req;

      // Resolve tenant ID from body or context
      const tenantId =
        typeof body.tenantId === 'string' && body.tenantId.length > 0 ? new UUID(body.tenantId) : ctx.resolvedTenantId;

      // Build base fields, only including optional properties when defined (exactOptionalPropertyTypes)
      const base = {
        type: body.type,
        tenantId,
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.targetEntityType !== undefined && { targetEntityType: body.targetEntityType }),
        ...(body.profileName !== undefined && { profileName: body.profileName }),
        ...(body.scheduleType !== undefined && {
          scheduleType: body.scheduleType,
          scheduleConfig: body.scheduleConfig,
        }),
      };

      let request;
      switch (body.dataSourceType) {
        case 'database':
          request = { ...base, dataSourceType: body.dataSourceType, dataSourceConfig: body.dataSourceConfig };
          break;
        case 'web_service':
          request = { ...base, dataSourceType: body.dataSourceType, dataSourceConfig: body.dataSourceConfig };
          break;
        case 'esri_service':
          request = { ...base, dataSourceType: body.dataSourceType, dataSourceConfig: body.dataSourceConfig };
          break;
        case 'file_location':
          request = { ...base, dataSourceType: body.dataSourceType, dataSourceConfig: body.dataSourceConfig };
          break;
      }

      const result = await mediator.execute('integration-profile.create', ctx, request);

      return reply.code(201).send(result);
    },
  });

  done();
};
