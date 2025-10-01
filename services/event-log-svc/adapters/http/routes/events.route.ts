import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { v4 as uuidv4 } from 'uuid';
import type {
  AggregationCriteria,
  EventSearchCriteria,
} from '../../../domain/entities/event-log.entity';
import type { IEventService } from '../../../domain/interfaces/event-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import {
  aggregationQuerySchema,
  aggregationResponseSchema,
  eventIdParamsSchema,
  eventListResponseSchema,
  eventResponseSchema,
  eventSearchQuerySchema,
  tenantHeaderSchema,
} from '../schemas/events.dto';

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
