import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';

const eventSearchQuerySchema = Type.Object({
  userId: Type.Optional(Type.String({ format: 'uuid' })),
  service: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.String()),
  fromDate: Type.Optional(Type.String({ format: 'date-time' })),
  toDate: Type.Optional(Type.String({ format: 'date-time' })),
  correlationId: Type.Optional(Type.String({ format: 'uuid' })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  cursor: Type.Optional(Type.String()),
  sort: Type.Optional(
    Type.Union([Type.Literal('createdAt:desc'), Type.Literal('createdAt:asc')], {
      default: 'createdAt:desc',
    }),
  ),
  piiLevel: Type.Optional(
    Type.Union([Type.Literal('masked'), Type.Literal('partial'), Type.Literal('decrypted')], {
      default: 'masked',
    }),
  ),
});

const eventLogSchema = Type.Object({
  id: Type.String(),
  userId: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  eventData: Type.Record(Type.String(), Type.Unknown()),
  correlationId: Type.Optional(Type.String()),
  sessionId: Type.Optional(Type.String()),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  occurredAt: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
});

const eventListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(eventLogSchema),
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

export interface SearchEventsRouteOptions {
  mediator: EventLogServiceMediator;
}

export const searchEventsRoute: FastifyPluginCallbackTypebox<SearchEventsRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: typeof eventSearchQuerySchema.static;
  }>({
    url: '/',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get events',
      description: 'Retrieves a list of events based on the provided query parameters.',
      tags: ['Events'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: eventSearchQuerySchema,
      response: {
        200: eventListResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { query } = request;

      const criteria = {
        tenantId: ctx.resolvedTenantId,
        limit: query.limit ?? 100,
        sortOrder: (query.sort === 'createdAt:asc' ? 'asc' : 'desc') as 'asc' | 'desc',
        ...(query.userId != null && { userId: new UUID(query.userId) }),
        ...(query.service != null && { service: query.service }),
        ...(query.eventType != null && { eventType: query.eventType }),
        ...(query.fromDate != null && { fromDate: new Date(query.fromDate) }),
        ...(query.toDate != null && { toDate: new Date(query.toDate) }),
        ...(query.correlationId != null && { correlationId: query.correlationId }),
        ...(query.cursor != null && { cursor: query.cursor }),
      };

      // Execute use case through mediator
      const result = await mediator.execute('event.search', ctx, {
        criteria,
        piiLevel: query.piiLevel ?? 'masked',
      });

      return reply.send({
        success: true,
        data: result.data.map(event => ({
          ...event,
          occurredAt: event.occurredAt.toISOString(),
          createdAt: event.createdAt.toISOString(),
        })),
        pagination: {
          limit: criteria.limit,
          hasMore: result.pagination.hasMore,
          nextCursor: result.pagination.nextCursor,
          totalCount: result.pagination.totalCount,
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      });
    },
  });

  done();
};
