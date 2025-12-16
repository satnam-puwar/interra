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

      const result = await mediator.execute('integration-profile.create', ctx, {
        type: body.type,
        tenantId,
        isActive: body.isActive,
        targetEntityType: body.targetEntityType,
        profileName: body.profileName,
        dataSourceType: body.dataSourceType,
        dataSourceConfig: body.dataSourceConfig,
        scheduleType: body.scheduleType,
        scheduleConfig: body.scheduleConfig,
      });

      return reply.code(201).send(result);
    },
  });

  done();
};
