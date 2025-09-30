import type { FastifyInstance } from 'fastify';
import type { IEventTypeService } from '../../../domain/interfaces/event-type-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import type { TenantAwareRequest } from '../middleware/tenant-resolution.middleware';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import { TenantHeaderSchema, ErrorResponseSchema } from '../schemas/events.dto';
import {
  EventTypeIdParamsSchema,
  CreateEventTypeSchema,
  UpdateEventTypeSchema,
  EventTypeQuerySchema,
  EventTypeResponseSchema,
  EventTypeListResponseSchema,
} from '../schemas/event-types.dto';
import { v4 as uuidv4 } from 'uuid';

export async function eventTypeRoutes(
  fastify: FastifyInstance,
  options: {
    eventTypeService: IEventTypeService;
    authClient: EventLogAuthorizationClient;
  },
): Promise<void> {
  // POST /event-types
  fastify.post(
    '/event-types',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        body: CreateEventTypeSchema,
        response: {
          201: EventTypeResponseSchema,
          400: ErrorResponseSchema,
          401: ErrorResponseSchema,
          403: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      const createRequest = {
        tenantId: tenantAwareRequest.resolvedTenantId,
        service: request.body.service,
        eventType: request.body.event_type,
        description: request.body.description,
        schemaVersion: request.body.schema_version || '1.0',
        jsonSchema: request.body.json_schema,
        createdBy: tenantAwareRequest.principal.userId,
      };

      const eventType = await options.eventTypeService.createEventType(
        createRequest,
        tenantAwareRequest.principal,
        tenantAwareRequest.resolvedTenantId,
      );

      reply.code(201);
      return {
        success: true,
        data: {
          ...eventType,
          created_at: eventType.createdAt.toISOString(),
          updated_at: eventType.updatedAt.toISOString(),
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlation_id: uuidv4(),
        },
      };
    },
  );

  // GET /event-types
  fastify.get(
    '/event-types',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        querystring: EventTypeQuerySchema,
        response: {
          200: EventTypeListResponseSchema,
          401: ErrorResponseSchema,
          403: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      const criteria = {
        tenantId: tenantAwareRequest.resolvedTenantId,
        service: request.query.service,
        isActive: request.query.is_active,
        limit: request.query.limit || 50,
        cursor: request.query.cursor,
      };

      const result = await options.eventTypeService.getEventTypes(
        criteria,
        tenantAwareRequest.principal,
        tenantAwareRequest.resolvedTenantId,
      );

      return {
        success: true,
        data: result.data.map(eventType => ({
          ...eventType,
          created_at: eventType.createdAt.toISOString(),
          updated_at: eventType.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
        meta: {
          timestamp: new Date().toISOString(),
          correlation_id: uuidv4(),
        },
      };
    },
  );

  // PUT /event-types/:id
  fastify.put(
    '/event-types/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        params: EventTypeIdParamsSchema,
        body: UpdateEventTypeSchema,
        response: {
          200: EventTypeResponseSchema,
          400: ErrorResponseSchema,
          401: ErrorResponseSchema,
          403: ErrorResponseSchema,
          404: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      const updates = {
        ...request.body,
        updatedBy: tenantAwareRequest.principal.userId,
        updatedAt: new Date(),
      };

      const eventType = await options.eventTypeService.updateEventType(
        request.params.id,
        updates,
        tenantAwareRequest.principal,
        tenantAwareRequest.resolvedTenantId,
      );

      return {
        success: true,
        data: {
          ...eventType,
          created_at: eventType.createdAt.toISOString(),
          updated_at: eventType.updatedAt.toISOString(),
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlation_id: uuidv4(),
        },
      };
    },
  );

  // DELETE /event-types/:id
  fastify.delete(
    '/event-types/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: TenantHeaderSchema,
        params: EventTypeIdParamsSchema,
        response: {
          204: { type: 'null' },
          401: ErrorResponseSchema,
          403: ErrorResponseSchema,
          404: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      await options.eventTypeService.deactivateEventType(
        request.params.id,
        tenantAwareRequest.principal,
        tenantAwareRequest.resolvedTenantId,
      );

      reply.code(204).send();
    },
  );
}
