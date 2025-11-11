import type { IEventTypeService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, tenantResolutionMiddleware } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '../schemas/header.schema';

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

export interface EventTypeRoutesOptions {
  eventTypeService: IEventTypeService;
}

export const eventTypeRoutes: FastifyPluginCallback<EventTypeRoutesOptions> = (fastify, opts, done) => {
  // POST /event-types - Create Event Type
  fastify.route<{
    Body: typeof createEventTypeSchema.static;
  }>({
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
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;

      const createRequest = {
        tenantId: resolvedTenantId,
        service: body.service,
        eventType: body.eventType,
        description: body.description,
        schemaVersion: body.schemaVersion ?? '1.0',
        createdBy: principal.userId,
        ...(body.jsonSchema != null && { jsonSchema: body.jsonSchema }),
      };

      const eventType = await opts.eventTypeService.createEventType(createRequest, principal, resolvedTenantId);

      return reply.code(201).send({
        success: true,
        data: {
          id: eventType.id.attributes.value,
          tenantId: eventType.attributes.tenantId.attributes.value,
          service: eventType.attributes.service,
          eventType: eventType.attributes.eventType,
          description: eventType.attributes.description,
          schemaVersion: eventType.attributes.schemaVersion,
          jsonSchema: eventType.attributes.jsonSchema ?? undefined,
          isActive: eventType.attributes.isActive,
          createdAt: eventType.createdAt.toISOString(),
          createdBy: eventType.createdBy.attributes.value,
          updatedAt: eventType.updatedAt.toISOString(),
          updatedBy: eventType.updatedBy.attributes.value,
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      });
    },
  });

  // GET /event-types - Get Event Types
  fastify.route<{
    Querystring: typeof eventTypeQuerySchema.static;
  }>({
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
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { query } = request;

      const criteria = {
        tenantId: resolvedTenantId,
        service: query.service,
        isActive: query.isActive,
        limit: query.limit ?? 50,
        cursor: query.cursor,
      };

      const result = await opts.eventTypeService.getEventTypes(criteria, principal, resolvedTenantId);

      return reply.send({
        success: true,
        data: result.data.map(eventType => ({
          id: eventType.id.attributes.value,
          tenantId: eventType.attributes.tenantId.attributes.value,
          service: eventType.attributes.service,
          eventType: eventType.attributes.eventType,
          description: eventType.attributes.description,
          schemaVersion: eventType.attributes.schemaVersion,
          jsonSchema: eventType.attributes.jsonSchema ?? undefined,
          isActive: eventType.attributes.isActive,
          createdAt: eventType.createdAt.toISOString(),
          createdBy: eventType.createdBy.attributes.value,
          updatedAt: eventType.updatedAt.toISOString(),
          updatedBy: eventType.updatedBy.attributes.value,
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
      });
    },
  });

  // PUT /event-types/:id - Update event type
  fastify.route<{
    Params: typeof eventTypeIdParamsSchema.static;
    Body: typeof updateEventTypeSchema.static;
  }>({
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
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;
      const { id } = request.params;

      const updates = {
        ...body,
        updatedBy: principal.userId.attributes.value,
        updatedAt: new Date(),
      };

      const eventType = await opts.eventTypeService.updateEventType(new UUID(id), updates, principal, resolvedTenantId);

      return reply.send({
        success: true,
        data: {
          id: eventType.id.attributes.value,
          tenantId: eventType.attributes.tenantId.attributes.value,
          service: eventType.attributes.service,
          eventType: eventType.attributes.eventType,
          description: eventType.attributes.description,
          schemaVersion: eventType.attributes.schemaVersion,
          jsonSchema: eventType.attributes.jsonSchema ?? undefined,
          isActive: eventType.attributes.isActive,
          createdAt: eventType.createdAt.toISOString(),
          createdBy: eventType.createdBy.attributes.value,
          updatedAt: eventType.updatedAt.toISOString(),
          updatedBy: eventType.updatedBy.attributes.value,
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      });
    },
  });

  // DELETE /event-types/:id - Delete event type
  fastify.route<{
    Params: typeof eventTypeIdParamsSchema.static;
  }>({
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
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;

      await opts.eventTypeService.deactivateEventType(new UUID(id), principal, resolvedTenantId);

      return reply.code(204).send();
    },
  });

  done();
};
