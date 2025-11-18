import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import type { ETLServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';

const listIncidentsQuerySchema = Type.Object({
  externalSource: Type.Optional(Type.String()),
  synced: Type.Optional(Type.Boolean()),
  since: Type.Optional(Type.String({ format: 'date-time' })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  offset: Type.Optional(Type.Integer({ minimum: 0, default: 0 })),
});

const listIncidentsResponseSchema = Type.Object({
  incidents: Type.Array(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      tenantId: Type.String({ format: 'uuid' }),
      externalId: Type.String(),
      externalSource: Type.String(),
      incidentNumber: Type.String(),
      description: Type.Union([Type.String(), Type.Null()]),
      status: Type.String(),
      locationAddress: Type.Union([Type.String(), Type.Null()]),
      locationLatitude: Type.Union([Type.Number(), Type.Null()]),
      locationLongitude: Type.Union([Type.Number(), Type.Null()]),
      occurredAt: Type.String({ format: 'date-time' }),
      syncedToIncidentSvc: Type.Boolean(),
      syncedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
      createdAt: Type.String({ format: 'date-time' }),
    }),
  ),
  total: Type.Integer(),
  limit: Type.Integer(),
  offset: Type.Integer(),
});

export interface ListIncidentsRouteOptions {
  mediator: ETLServiceMediator;
}

export const listIncidentsRoute: FastifyPluginCallback<ListIncidentsRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'GET',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Warehouse'],
      summary: 'List incidents from warehouse',
      description: 'Retrieves transformed incident data from the warehouse for consumption by other services',
      security: [{ bearerAuth: [] }],
      querystring: listIncidentsQuerySchema,
      response: {
        200: listIncidentsResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const query = request.query as {
        externalSource?: string;
        synced?: boolean;
        since?: string;
        limit?: number;
        offset?: number;
      };

      const result = await mediator.execute('warehouse.incidents.list', ctx, {
        tenantId: ctx.resolvedTenantId,
        externalSource: query.externalSource,
        synced: query.synced,
        since: query.since ? new Date(query.since) : undefined,
        limit: query.limit ?? 100,
        offset: query.offset ?? 0,
      });

      return reply.send(result);
    },
  });

  done();
};
