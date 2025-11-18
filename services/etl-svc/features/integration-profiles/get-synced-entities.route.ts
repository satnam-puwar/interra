import type { FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import * as GetSyncedEntities from './get-synced-entities.use-case';

export interface GetSyncedEntitiesRouteOptions {
  mediator: ETLServiceMediator;
}

const syncedEntitySchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  externalId: Type.String(),
  incidentNumber: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  status: Type.String(),
  occurredAt: Type.String({ format: 'date-time' }),
  syncedToIncidentSvc: Type.Boolean(),
  syncedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
});

const getSyncedEntitiesResponseSchema = Type.Object({
  entities: Type.Array(syncedEntitySchema),
});

export const getSyncedEntitiesRoute: FastifyPluginCallback<GetSyncedEntitiesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'GET',
    url: '/:id/synced-entities',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Get synced entities for an integration profile',
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      querystring: Type.Object({
        limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 10 })),
      }),
      response: {
        200: getSyncedEntitiesResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const { id } = req.params as { id: string };
      const { limit } = req.query as { limit?: number };

      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute(GetSyncedEntities.key, ctx, {
        id,
        limit,
      });

      return reply.send(result);
    },
  });

  done();
};
