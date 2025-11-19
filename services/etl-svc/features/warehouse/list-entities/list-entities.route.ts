import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import type { ETLServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { WarehouseEntityType } from '@domain/entities/warehouse-entity.entity';

const listEntitiesQuerySchema = Type.Object({
  entityType: Type.Optional(Type.String()),
  externalSource: Type.Optional(Type.String()),
  synced: Type.Optional(Type.Boolean()),
  since: Type.Optional(Type.String({ format: 'date-time' })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  offset: Type.Optional(Type.Integer({ minimum: 0, default: 0 })),
});

const listEntitiesResponseSchema = Type.Object({
  entities: Type.Array(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      tenantId: Type.String({ format: 'uuid' }),
      integrationId: Type.String({ format: 'uuid' }),
      entityType: Type.String(),
      externalId: Type.String(),
      externalSource: Type.String(),
      entityData: Type.Record(Type.String(), Type.Unknown()),
      syncedToTargetSvc: Type.Boolean(),
      syncedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
      createdAt: Type.String({ format: 'date-time' }),
    }),
  ),
  total: Type.Integer(),
  limit: Type.Integer(),
  offset: Type.Integer(),
});

export interface ListEntitiesRouteOptions {
  mediator: ETLServiceMediator;
}

export const listEntitiesRoute: FastifyPluginCallback<ListEntitiesRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'GET',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Warehouse'],
      summary: 'List entities from warehouse',
      description: 'Retrieves transformed entity data from the warehouse for consumption by other services',
      security: [{ bearerAuth: [] }],
      querystring: listEntitiesQuerySchema,
      response: {
        200: listEntitiesResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const query = request.query as {
        entityType?: string;
        externalSource?: string;
        synced?: boolean;
        since?: string;
        limit?: number;
        offset?: number;
      };

      const result = await mediator.execute('warehouse.entities.list', ctx, {
        tenantId: ctx.resolvedTenantId,
        entityType: query.entityType as WarehouseEntityType | undefined,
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
