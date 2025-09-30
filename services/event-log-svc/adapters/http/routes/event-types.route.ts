import type { FastifyInstance } from 'fastify';
import type { IEventTypeService } from '../../../domain/interfaces/event-type-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import type { TenantAwareRequest } from '../middleware/tenant-resolution.middleware';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import { tenantHeaderSchema } from '../schemas/events.dto';
import { errorResponseSchemass } from '@intterra/http/schemas/error-response-schema';
import {
  eventTypeIdParamsSchema,
  createEventTypeSchema,
  updateEventTypeSchema,
  eventTypeQuerySchema,
  eventTypeResponseSchema,
  eventTypeListResponseSchema,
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
        headers: tenantHeaderSchema,
        body: createEventTypeSchema,
        response: {
          201: eventTypeResponseSchema,
          400: errorResponseSchemas,
          401: errorResponseSchemas,
          403: errorResponseSchemas,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      const createRequest = {
        tenantId: tenantAwareRequest.resolvedTenantId,
        service: request.body.service,
        eventType: request.body.eventType,
        description: request.body.description,
        schemaVersion: request.body.schemaVersion || '1.0',
        jsonSchema: request.body.jsonSchema,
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
          createdAt: eventType.createdAt.toISOString(),
          updatedAt: eventType.updatedAt.toISOString(),
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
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
        headers: tenantHeaderSchema,
        querystring: eventTypeQuerySchema,
        response: {
          200: eventTypeListResponseSchema,
          401: errorResponseSchemas,
          403: errorResponseSchemas,
        },
      },
    },
    async (request, reply) => {
      const tenantAwareRequest = request as TenantAwareRequest;

      const criteria = {
        tenantId: tenantAwareRequest.resolvedTenantId,
        service: request.query.service,
        isActive: request.query.isActive,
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
          createdAt: eventType.createdAt.toISOString(),
          updatedAt: eventType.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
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
        headers: tenantHeaderSchema,
        params: eventTypeIdParamsSchema,
        body: updateEventTypeSchema,
        response: {
          200: eventTypeResponseSchema,
          400: errorResponseSchemas,
          401: errorResponseSchemas,
          403: errorResponseSchemas,
          404: errorResponseSchemas,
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
          createdAt: eventType.createdAt.toISOString(),
          updatedAt: eventType.updatedAt.toISOString(),
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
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
        headers: tenantHeaderSchema,
        params: eventTypeIdParamsSchema,
        response: {
          204: { type: 'null' },
          401: errorResponseSchemas,
          403: errorResponseSchemas,
          404: errorResponseSchemas,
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
