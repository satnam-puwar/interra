import type { IEventTypeService } from '@domain/interfaces/event-type-service';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantResolutionMiddleware } from '../middleware/tenant-resolution.middleware';
import { tenantHeaderSchema } from '../schemas/header.schema';
import type { AuthenticatedRequest } from '../schemas/request.schema';

const eventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID',
  }),
});

const createEventTypeSchema = Type.Object({
  service: Type.String({ maxLength: 100 }),
  eventType: Type.String({ maxLength: 200 }),
  description: Type.String(),
  schemaVersion: Type.String({ default: '1.0' }),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

const updateEventTypeSchema = Type.Object({
  description: Type.Optional(Type.String()),
  schemaVersion: Type.Optional(Type.String()),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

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

const eventTypeResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: eventTypeSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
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

export function eventTypeRoutes(
  fastify: FastifyInstance,
  eventTypeService: IEventTypeService,
): void {
  // Create Event Type
  const createEventTypeRoute: RouteOptions = {
    url: '/event-types',
    method: 'POST',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Create a new event type',
      description: 'Creates a new event type with the provided details.',
      tags: ['Event Types'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: createEventTypeSchema,
      response: {
        201: eventTypeResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event-type:create',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof createEventTypeSchema.static;

      const createRequest = {
        tenantId: resolvedTenantId.attributes.value,
        service: body.service,
        eventType: body.eventType,
        description: body.description,
        schemaVersion: body.schemaVersion ?? '1.0',
        jsonSchema: body.jsonSchema ?? undefined,
        createdBy: principal.userId.attributes.value,
      };

      const eventType = await eventTypeService.createEventType(
        createRequest,
        principal,
        resolvedTenantId,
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
  };

  // Get Event Types
  const getEventTypesRoute: RouteOptions = {
    url: '/event-types',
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, _reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const query = request.query as typeof eventTypeQuerySchema.static;

      const criteria = {
        tenantId: resolvedTenantId.attributes.value,
        service: query.service,
        isActive: query.isActive,
        limit: query.limit ?? 50,
        cursor: query.cursor,
      };

      const result = await eventTypeService.getEventTypes(criteria, principal, resolvedTenantId);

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
  };

  // Update event type
  const updateEventTypeRoute: RouteOptions = {
    url: '/event-types/:id',
    method: 'PUT',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update event type',
      description: 'Updates an existing event type with the provided details.',
      tags: ['Event Types'],
      security: [{ bearerAuth: [] }],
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
    config: {
      auth: {
        requires: [
          {
            action: 'event-type:update',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async request => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof updateEventTypeSchema.static;
      const { id } = request.params as { id: string };

      const updates = {
        ...body,
        updatedBy: principal.userId.attributes.value,
        updatedAt: new Date(),
      };

      const eventType = await eventTypeService.updateEventType(
        id,
        updates,
        principal,
        resolvedTenantId,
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
  };

  // delete event type
  const deleteEventTypeRoute: RouteOptions = {
    url: '/event-types/:id',
    method: 'DELETE',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Delete event type',
      description: 'Deletes an existing event type by ID.',
      tags: ['Event Types'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: eventTypeIdParamsSchema,
      response: {
        204: { type: 'null' },
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event-type:delete',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, _reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      await eventTypeService.deactivateEventType(id, principal, resolvedTenantId);

      _reply.code(204).send();
    },
  };

  // register routes
  fastify.route(createEventTypeRoute);
  fastify.route(getEventTypesRoute);
  fastify.route(updateEventTypeRoute);
  fastify.route(deleteEventTypeRoute);
}
