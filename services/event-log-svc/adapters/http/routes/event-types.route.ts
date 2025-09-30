import type { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import type { IEventTypeService } from '../../../domain/interfaces/event-type-service';
import type { EventLogAuthorizationClient } from '../../../infrastructure/authorization/authorization-client';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import {
  createEventTypeSchema,
  eventTypeIdParamsSchema,
  eventTypeListResponseSchema,
  eventTypeQuerySchema,
  eventTypeResponseSchema,
  updateEventTypeSchema,
} from '../schemas/event-types.dto';
import { tenantHeaderSchema } from '../schemas/events.dto';
import { errorResponseSchemas } from '@intterra/http';

export async function eventTypeRoutes(
  fastify: FastifyInstance,
  options: {
    eventTypeService: IEventTypeService;
    authClient: EventLogAuthorizationClient;
  },
): Promise<void> {
  // POST /event-types
  fastify.post<{
    Body: {
      service: string;
      eventType: string;
      description: string;
      schemaVersion?: string;
      jsonSchema?: Record<string, unknown>;
    };
  }>(
    '/event-types',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        body: createEventTypeSchema,
        response: {
          201: eventTypeResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (request, reply) => {
      const createRequest = {
        tenantId: request.resolvedTenantId.attributes.value,
        service: request.body.service,
        eventType: request.body.eventType,
        description: request.body.description,
        schemaVersion: request.body.schemaVersion ?? '1.0',
        jsonSchema: request.body.jsonSchema ?? undefined,
        createdBy: request.principal.userId.attributes.value,
      };

      const eventType = await options.eventTypeService.createEventType(
        createRequest,
        request.principal,
        request.resolvedTenantId,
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
  fastify.get<{
    Querystring: {
      service?: string;
      isActive?: boolean;
      limit?: number;
      cursor?: string;
    };
  }>(
    '/event-types',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        querystring: eventTypeQuerySchema,
        response: {
          200: eventTypeListResponseSchema,
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (request, _reply) => {
      const criteria = {
        tenantId: request.resolvedTenantId.attributes.value,
        service: request.query.service,
        isActive: request.query.isActive,
        limit: request.query.limit ?? 50,
        cursor: request.query.cursor,
      };

      const result = await options.eventTypeService.getEventTypes(
        criteria,
        request.principal,
        request.resolvedTenantId,
      );

      return {
        success: true,
        data: result.data.map(eventType => ({
          ...eventType,
          createdAt: eventType.createdAt.toISOString(),
          updatedAt: eventType.updatedAt.toISOString(),
        })),
        pagination: {
          limit: criteria.limit,
          hasMore: result.hasMore,
          nextCursor: result.nextCursor,
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      };
    },
  );

  // PUT /event-types/:id
  fastify.put<{
    Params: { id: string };
    Body: {
      description?: string;
      schemaVersion?: string;
      jsonSchema?: Record<string, unknown>;
    };
  }>(
    '/event-types/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        params: eventTypeIdParamsSchema,
        body: updateEventTypeSchema,
        response: {
          200: eventTypeResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async request => {
      const updates = {
        ...request.body,
        updatedBy: request.principal.userId.attributes.value,
        updatedAt: new Date(),
      };

      const eventType = await options.eventTypeService.updateEventType(
        request.params.id,
        updates,
        request.principal,
        request.resolvedTenantId,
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
  fastify.delete<{
    Params: { id: string };
  }>(
    '/event-types/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        headers: tenantHeaderSchema,
        params: eventTypeIdParamsSchema,
        response: {
          204: { type: 'null' },
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (request, _reply) => {
      await options.eventTypeService.deactivateEventType(
        request.params.id,
        request.principal,
        request.resolvedTenantId,
      );

      _reply.code(204).send();
    },
  );

  return Promise.resolve();
}
