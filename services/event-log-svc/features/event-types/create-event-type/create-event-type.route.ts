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

const createEventTypeSchema = Type.Object({
  service: Type.String({ maxLength: 100 }),
  eventType: Type.String({ maxLength: 200 }),
  description: Type.String(),
  schemaVersion: Type.String({ default: '1.0' }),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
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

export interface CreateEventTypeRouteOptions {
  mediator: EventLogServiceMediator;
}

export const createEventTypeRoute: FastifyPluginCallbackTypebox<CreateEventTypeRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Body: typeof createEventTypeSchema.static;
  }>({
    url: '/',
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
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { body } = request;

      // Execute use case through mediator
      const { eventType } = await mediator.execute('event-type.create', ctx, {
        service: body.service,
        eventType: body.eventType,
        description: body.description,
        schemaVersion: body.schemaVersion ?? '1.0',
        jsonSchema: body.jsonSchema ?? null,
      });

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

  done();
};
