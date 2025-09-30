import type { FastifyInstance } from 'fastify';
import type { IEventService } from '../../../domain/interfaces/event-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import type { TenantAwareRequest } from '../middleware/tenant-resolution.middleware';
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
import { errorResponseSchemas } from '@intterra/http/schemas/error-response-schema';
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
    preHandler: [tenantResolutionMiddleware],
    schema: {
      headers: tenantHeaderSchema,
      querystring: eventSearchQuerySchema,
      response: {
        200: eventListResponseSchema,
        400: errorResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
      },
    },
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    const criteria = {
      tenantId: tenantAwareRequest.resolvedTenantId,
      userId: request.query.userId,
      service: request.query.service,
      eventType: request.query.eventType,
      fromDate: request.query.fromDate ? new Date(request.query.fromDate) : undefined,
      toDate: request.query.toDate ? new Date(request.query.toDate) : undefined,
      correlationId: request.query.correlationId,
      limit: request.query.limit || 100,
      cursor: request.query.cursor,
      sortOrder: (request.query.sort === 'createdAt:asc' ? 'asc' : 'desc') as 'asc' | 'desc',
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
        occurredAt: event.occurredAt.toISOString(),
        createdAt: event.createdAt.toISOString(),
      })),
      pagination: result.pagination,
      meta: {
        timestamp: new Date().toISOString(),
        correlationId: uuidv4(),
      },
    };
  });

  // GET /events/:id
  fastify.get('/events/:id', {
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
  });

  // GET /events/aggregate
  fastify.get('/events/aggregate', {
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
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;

    const criteria = {
      tenantId: tenantAwareRequest.resolvedTenantId,
      aggregationType: request.query.aggregationType,
      service: request.query.service,
      eventType: request.query.eventType,
      fromDate: new Date(request.query.fromDate),
      toDate: new Date(request.query.toDate),
      groupBy: request.query.groupBy,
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
        correlationId: uuidv4(),
      },
    };
  });
}