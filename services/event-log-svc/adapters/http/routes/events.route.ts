import type { AggregationCriteria, EventSearchCriteria } from '@domain/entities/event-log.entity';
import type { IEventService } from '@domain/interfaces/event-service';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import { tenantHeaderSchema } from '../schemas/header.schema';
import type { AuthenticatedRequest } from '../schemas/request.schema';

const eventIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event UUID',
  }),
});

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
});

const aggregationQuerySchema = Type.Object({
  aggregationType: Type.Union([
    Type.Literal('dailyCounts'),
    Type.Literal('hourlyCounts'),
    Type.Literal('serviceSummary'),
    Type.Literal('eventTypeSummary'),
  ]),
  service: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.String()),
  fromDate: Type.String({ format: 'date-time' }),
  toDate: Type.String({ format: 'date-time' }),
  groupBy: Type.Optional(
    Type.Union([Type.Literal('service'), Type.Literal('eventType'), Type.Literal('userId')]),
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

const eventResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: eventLogSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

const aggregationResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Object({
    aggregationType: Type.String(),
    period: Type.Object({
      from: Type.String({ format: 'date-time' }),
      to: Type.String({ format: 'date-time' }),
    }),
    results: Type.Array(
      Type.Object(
        {
          date: Type.Optional(Type.String()),
          totalEvents: Type.Integer(),
          breakdown: Type.Optional(Type.Record(Type.String(), Type.Integer())),
        },
        { additionalProperties: false },
      ),
    ),
    summary: Type.Object({
      totalEvents: Type.Integer(),
      averagePerDay: Type.Optional(Type.Number()),
      peakDay: Type.Optional(Type.String()),
      peakEvents: Type.Optional(Type.Integer()),
    }),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export function eventRoutes(fastify: FastifyInstance, eventService: IEventService): void {
  const getEvents: RouteOptions = {
    url: '/events',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event types',
      description: 'Retrieves a list of event types based on the provided query parameters.',
      tags: ['Event Types'],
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async request => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const query = request.query as typeof eventSearchQuerySchema.static;

      const criteria: EventSearchCriteria = {
        tenantId: resolvedTenantId.attributes.value,
        limit: query.limit ?? 100,
        sortOrder: (query.sort === 'createdAt:asc' ? 'asc' : 'desc') as 'asc' | 'desc',
        ...(query.userId != null && { userId: query.userId }),
        ...(query.service != null && { service: query.service }),
        ...(query.eventType != null && { eventType: query.eventType }),
        ...(query.fromDate != null && { fromDate: new Date(query.fromDate) }),
        ...(query.toDate != null && { toDate: new Date(query.toDate) }),
        ...(query.correlationId != null && { correlationId: query.correlationId }),
        ...(query.cursor != null && { cursor: query.cursor }),
      };

      const result = await eventService.getEvents(criteria, principal, resolvedTenantId);

      return {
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
      };
    },
  };

  const getEventById: RouteOptions = {
    url: '/events/:id',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event by ID',
      description: 'Retrieves a specific event by its ID.',
      tags: ['Events'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: eventIdParamsSchema,
      response: {
        200: eventResponseSchema,
        404: errorResponseSchemas[404],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event:read',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, _reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      const event = await eventService.getEventById(id, principal, resolvedTenantId);

      if (!event) {
        throw new NotFoundError(`Event with ID ${id} not found`);
      }

      return {
        success: true,
        data: {
          ...event,
          occurredAt: event.occurredAt.toISOString(),
          createdAt: event.createdAt.toISOString(),
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      };
    },
  };

  const getEventAggregations: RouteOptions = {
    url: '/events/aggregate',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event aggregations',
      description: 'Retrieves aggregated event data based on the provided criteria.',
      tags: ['Events'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: aggregationQuerySchema,
      response: {
        200: aggregationResponseSchema,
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event-aggregate', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async request => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const query = request.query as typeof aggregationQuerySchema.static;

      const criteria: AggregationCriteria = {
        tenantId: resolvedTenantId.attributes.value,
        aggregationType: query.aggregationType as AggregationCriteria['aggregationType'],
        fromDate: new Date(query.fromDate),
        toDate: new Date(query.toDate),
        ...(query.service != null && { service: query.service }),
        ...(query.eventType != null && { eventType: query.eventType }),
        ...(query.groupBy != null && { groupBy: query.groupBy }),
      };

      const result = await eventService.getAggregations(criteria, principal, resolvedTenantId);

      return {
        success: true,
        data: {
          ...result,
          period: {
            from: result.period.from.toISOString(),
            to: result.period.to.toISOString(),
          },
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      };
    },
  };

  fastify.route(getEvents);
  fastify.route(getEventById);
  fastify.route(getEventAggregations);
}
