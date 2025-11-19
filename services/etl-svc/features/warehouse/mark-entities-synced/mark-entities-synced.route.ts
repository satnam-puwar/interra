import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import type { ETLServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';

const markSyncedRequestSchema = Type.Object({
  entityIds: Type.Array(Type.String({ format: 'uuid' })),
});

const markSyncedResponseSchema = Type.Object({
  markedCount: Type.Integer(),
});

export interface MarkEntitiesSyncedRouteOptions {
  mediator: ETLServiceMediator;
}

export const markEntitiesSyncedRoute: FastifyPluginCallback<MarkEntitiesSyncedRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route({
    method: 'POST',
    url: '/mark-synced',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Warehouse'],
      summary: 'Mark entities as synced',
      description: 'Marks warehouse entities as successfully synced to target service',
      security: [{ bearerAuth: [] }],
      body: markSyncedRequestSchema,
      response: {
        200: markSyncedResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const body = request.body as {
        entityIds: string[];
      };

      const result = await mediator.execute('warehouse.entities.markSynced', ctx, {
        entityIds: body.entityIds,
      });

      return reply.send(result);
    },
  });

  done();
};
