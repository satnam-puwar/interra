import type { FastifyInstance } from 'fastify';
import type { IEventService } from '../../../domain/interfaces/event-service';
import type {
  AggregationCriteria,
  EventSearchCriteria,
} from '../../../domain/entities/event-log.entity';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import {
  tenantHeaderSchema,
  eventIdParamsSchema,
  eventSearchQuerySchema,
  aggregationQuerySchema,
  eventListResponseSchema,
  eventResponseSchema,
  aggregationResponseSchema,
} from '../schemas/events.dto';
import {
  errorResponseSchema,
  errorResponseSchemas,
} from '@intterra/http/schemas/error-response-schema';
import { v4 as uuidv4 } from 'uuid';

export async function eventRoutes(
  fastify: FastifyInstance,
  options: {
    eventService: IEventService;
    authClient: EventLogAuthorizationClient;
  },
): Promise<void> {
  // GET /events
  fastify.get<{
    Querystring: {
      userId?: string;
      service?: string;
      eventType?: string;
      fromDate?: string;
      toDate?: string;
      correlationId?: string;
      limit?: number;
      cursor?: string;
      sort?: string;
    };
  }>(
    '/events',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        querystring: eventSearchQuerySchema,
        response: {
          200: eventListResponseSchema,
          400: errorResponseSchema[400],
          401: errorResponseSchema[401],
          403: errorResponseSchema[403],
        },
      },
    },
    async request => {
      const criteria: EventSearchCriteria = {
        tenantId: request.resolvedTenantId.attributes.value,
        limit: request.query.limit ?? 100,
        sortOrder: (request.query.sort === 'createdAt:asc' ? 'asc' : 'desc') as 'asc' | 'desc',
        ...(request.query.userId != null && { userId: request.query.userId }),
        ...(request.query.service != null && { service: request.query.service }),
        ...(request.query.eventType != null && { eventType: request.query.eventType }),
        ...(request.query.fromDate != null && { fromDate: new Date(request.query.fromDate) }),
        ...(request.query.toDate != null && { toDate: new Date(request.query.toDate) }),
        ...(request.query.correlationId != null && { correlationId: request.query.correlationId }),
        ...(request.query.cursor != null && { cursor: request.query.cursor }),
      };

      const result = await options.eventService.getEvents(
        criteria,
        request.principal,
        request.resolvedTenantId,
      );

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
  );

  // GET /events/:id
  fastify.get<{
    Params: { id: string };
  }>(
    '/events/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        params: eventIdParamsSchema,
        response: {
          200: eventResponseSchema,
          404: errorResponseSchemas[404],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (request, _reply) => {
      const event = await options.eventService.getEventById(
        request.params.id,
        request.principal,
        request.resolvedTenantId,
      );

      if (!event) {
        _reply.code(404);
        return {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Event not found' },
          meta: {
            timestamp: new Date().toISOString(),
            correlationId: uuidv4(),
          },
        };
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
  );

  // GET /events/aggregate
  fastify.get<{
    Querystring: {
      aggregationType: 'daily_counts' | 'hourly_counts' | 'service_summary' | 'event_type_summary';
      service?: string;
      eventType?: string;
      fromDate: string;
      toDate: string;
      groupBy?: string;
    };
  }>(
    '/events/aggregate',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        querystring: aggregationQuerySchema,
        response: {
          200: aggregationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async request => {
      const criteria: AggregationCriteria = {
        tenantId: request.resolvedTenantId.attributes.value,
        aggregationType: request.query.aggregationType,
        fromDate: new Date(request.query.fromDate),
        toDate: new Date(request.query.toDate),
        ...(request.query.service != null && { service: request.query.service }),
        ...(request.query.eventType != null && { eventType: request.query.eventType }),
        ...(request.query.groupBy != null && { groupBy: request.query.groupBy }),
      };

      const result = await options.eventService.getAggregations(
        criteria,
        request.principal,
        request.resolvedTenantId,
      );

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
  );

  return Promise.resolve();
}
