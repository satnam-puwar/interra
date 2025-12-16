import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  updateIntegrationProfileRequestSchema,
  updateIntegrationProfileResponseSchema,
} from '../schemas/integration-profile.schema';

const paramsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

export interface UpdateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const updateIntegrationProfileRoute: FastifyPluginCallbackTypebox<UpdateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof paramsSchema.static;
    Body: typeof updateIntegrationProfileRequestSchema.static;
  }>({
    method: 'PATCH',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      params: paramsSchema,
      body: updateIntegrationProfileRequestSchema,
      response: {
        200: updateIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { id } = req.params;
      const { body } = req;

      const result = await mediator.execute('integration-profile.update', ctx, {
        id: new UUID(id),
        type: body.type,
        tenantId: body.tenantId !== undefined ? new UUID(body.tenantId) : undefined,
        isActive: body.isActive,
        targetEntityType: body.targetEntityType,
        profileName: body.profileName,
        dataSourceType: body.dataSourceType,
        dataSourceConfig: body.dataSourceConfig,
        scheduleType: body.scheduleType,
        scheduleConfig: body.scheduleConfig,
      });

      return reply.send(result);
    },
  });

  done();
};
