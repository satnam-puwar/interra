import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import type { ETLServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';

const markSyncedRequestSchema = Type.Object({
  incidentIds: Type.Array(Type.String({ format: 'uuid' })),
  tenantId: Type.String({ format: 'uuid' }),
});

const markSyncedResponseSchema = Type.Object({
  markedCount: Type.Integer(),
});

export interface MarkIncidentsSyncedRouteOptions {
  mediator: ETLServiceMediator;
}

export const markIncidentsSyncedRoute: FastifyPluginCallback<MarkIncidentsSyncedRouteOptions> = (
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
      summary: 'Mark incidents as synced',
      description: 'Marks incidents as successfully synced to incident-svc',
      security: [{ bearerAuth: [] }],
      body: markSyncedRequestSchema,
      response: {
        200: markSyncedResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const body = request.body as {
        incidentIds: string[];
        tenantId: string;
      };

      const result = await mediator.execute('warehouse.incidents.markSynced', ctx, {
        incidentIds: body.incidentIds,
        tenantId: new UUID(body.tenantId),
      });

      return reply.send(result);
    },
  });

  done();
};
