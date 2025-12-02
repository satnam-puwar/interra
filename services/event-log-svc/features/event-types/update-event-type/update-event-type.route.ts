import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';

const eventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID',
  }),
});

const updateEventTypeSchema = Type.Object({
  description: Type.Optional(Type.String()),
  schemaVersion: Type.Optional(Type.String()),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

const eventTypeSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  description: Type.String({ minLength: 1, maxLength: 500 }),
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

export interface UpdateEventTypeRouteOptions {
  mediator: EventLogServiceMediator;
}

export const updateEventTypeRoute: FastifyPluginCallbackTypebox<UpdateEventTypeRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof eventTypeIdParamsSchema.static;
    Body: typeof updateEventTypeSchema.static;
  }>({
    url: '/:id',
    method: 'PATCH',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update an event type',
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
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;
      const { body } = request;

      // Execute use case through mediator
      const { eventType } = await mediator.execute('event-type.update', ctx, {
        id: new UUID(id),
        description: body.description ?? '',
        schemaVersion: body.schemaVersion ?? '1',
        jsonSchema: body.jsonSchema ?? {},
      });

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

  done();
};
