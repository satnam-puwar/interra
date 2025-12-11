import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { UUID } from '@intterra/shared-domain/value-objects';
import { deleteIntegrationProfileResponseSchema } from '../schemas/integration-profile.schema';

const paramsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

export interface DeleteIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const deleteIntegrationProfileRoute: FastifyPluginCallbackTypebox<DeleteIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof paramsSchema.static;
  }>({
    method: 'DELETE',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      params: paramsSchema,
      response: {
        200: deleteIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { id } = req.params;

      const result = await mediator.execute('integration-profile.delete', ctx, {
        id: new UUID(id),
      });

      return reply.send(result);
    },
  });

  done();
};
