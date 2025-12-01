import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';

const eventTypeQuerySchema = Type.Object({
  service: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean({ default: true })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
  cursor: Type.Optional(Type.String()),
});

const eventTypeSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  description: Type.String(),
  schemaVersion: Type.String(),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
  updatedAt: Type.String({ format: 'date-time' }),
  updatedBy: Type.String(),
});

const eventTypeListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(eventTypeSchema),
  pagination: Type.Object({
    limit: Type.Integer(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
    totalCount: Type.Optional(Type.Integer()),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface GetEventTypesRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getEventTypesRoute: FastifyPluginCallbackTypebox<GetEventTypesRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: typeof eventTypeQuerySchema.static;
  }>({
    url: '/',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event types',
      description: 'Retrieves a list of event types based on the provided query parameters.',
      tags: ['Event Types'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: eventTypeQuerySchema,
      response: {
        200: eventTypeListResponseSchema,
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event-type:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { query } = request;

      const criteria = {
        tenantId: ctx.resolvedTenantId,
        service: query.service,
        isActive: query.isActive,
        limit: query.limit ?? 50,
        cursor: query.cursor,
      };

      // Execute use case through mediator
      const result = await mediator.execute('event-type.get-many', ctx, { criteria });

      return reply.send({
        success: true,
        data: result.data.map(eventType => ({
          id: eventType.id.attributes.value,
          tenantId: eventType.attributes.tenantId.attributes.value,
          service: eventType.attributes.service,
          eventType: eventType.attributes.eventType,
          description: eventType.attributes.description,
          schemaVersion: eventType.attributes.schemaVersion,
          jsonSchema: eventType.attributes.jsonSchema ?? undefined,
          isActive: eventType.attributes.isActive,
          createdAt: eventType.createdAt.toISOString(),
          createdBy: eventType.createdBy.attributes.value,
          updatedAt: eventType.updatedAt.toISOString(),
          updatedBy: eventType.updatedBy.attributes.value,
        })),
        pagination: {
          limit: result.pagination.limit,
          hasMore: result.pagination.hasMore,
          nextCursor: result.pagination.nextCursor,
          totalCount: result.pagination.totalCount,
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: new UUID().attributes.value,
        },
      });
    },
  });

  done();
};
