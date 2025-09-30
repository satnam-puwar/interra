import type { FastifyInstance } from 'fastify';
import type { IEventService } from '../../../domain/interfaces/event-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import type { TenantAwareRequest } from '../middleware/tenant-resolution.middleware';
import { authorizationMiddleware } from '../middleware/authorization.middleware';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import {
  TenantHeaderSchema,
  EventIdParamsSchema,
  EventSearchQuerySchema,
  AggregationQuerySchema,
  EventListResponseSchema,
  EventResponseSchema,
  AggregationResponseSchema,
  ErrorResponseSchema,
} from '../schemas/events.dto';
import { v4 as uuidv4 } from 'uuid';

export async function eventRoutes(
  fastify: FastifyInstance,
  options: {
    eventService: IEventService;
    authClient: EventLogAuthorizationClient;
  }
): Promise<void> {
  
  // GET /events
  fastify.get('/events', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      querystring: EventSearchQuerySchema,
      response: {
        200: EventListResponseSchema,
        400: ErrorResponseSchema,
        401: ErrorResponseSchema,
        403: ErrorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    const criteria = {
      tenantId: tenantAwareRequest.resolvedTenantId,
      userId: request.query.user_id,
      service: request.query.service,
      eventType: request.query.event_type,
      fromDate: request.query.from_date ? new Date(request.query.from_date) : undefined,
      toDate: request.query.to_date ? new Date(request.query.to_date) : undefined,
      correlationId: request.query.correlation_id,
      limit: request.query.limit || 100,
      cursor: request.query.cursor,
      sortOrder: (request.query.sort === 'created_at:asc' ? 'asc' : 'desc') as 'asc' | 'desc',
    };

    const result = await options.eventService.getEvents(
      criteria,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );

    return {
      success: true,
      data: result.data.map(event => ({
        ...event,
        occurred_at: event.occurredAt.toISOString(),
        created_at: event.createdAt.toISOString(),
      })),
      pagination: result.pagination,
      meta: {
        timestamp: new Date().toISOString(),
        correlation_id: uuidv4(),
      },
    };
  });

  // GET /events/:id
  fastify.get('/events/:id', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      params: EventIdParamsSchema,
      response: {
        200: EventResponseSchema,
        404: ErrorResponseSchema,
        401: ErrorResponseSchema,
        403: ErrorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;

    const event = await options.eventService.getEventById(
      request.params.id,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );

    if (!event) {
      reply.code(404);
      return {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Event not found' },
        meta: {
          timestamp: new Date().toISOString(),
          correlation_id: uuidv4(),
        },
      };
    }

    return {
      success: true,
      data: {
        ...event,
        occurred_at: event.occurredAt.toISOString(),
        created_at: event.createdAt.toISOString(),
      },
      meta: {
        timestamp: new Date().toISOString(),
        correlation_id: uuidv4(),
      },
    };
  });

  // GET /events/aggregate
  fastify.get('/events/aggregate', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      querystring: AggregationQuerySchema,
      response: {
        200: AggregationResponseSchema,
        400: ErrorResponseSchema,
        401: ErrorResponseSchema,
        403: ErrorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;

    const criteria = {
      tenantId: tenantAwareRequest.resolvedTenantId,
      aggregationType: request.query.aggregation_type,
      service: request.query.service,
      eventType: request.query.event_type,
      fromDate: new Date(request.query.from_date),
      toDate: new Date(request.query.to_date),
      groupBy: request.query.group_by,
    };

    const result = await options.eventService.getAggregations(
      criteria,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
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
        correlation_id: uuidv4(),
      },
    };
  });
}