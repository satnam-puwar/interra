import type { PIILevel } from '@domain/entities';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';

const eventIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event UUID',
  }),
});

const piiLevelQuerySchema = Type.Object({
  piiLevel: Type.Optional(
    Type.Union([Type.Literal('masked'), Type.Literal('partial'), Type.Literal('decrypted')], {
      default: 'masked',
    }),
  ),
});

const eventLogSchema = Type.Object({
  id: Type.String(),
  userId: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  eventData: Type.Record(Type.String(), Type.Unknown()),
  correlationId: Type.Optional(Type.String()),
  sessionId: Type.Optional(Type.String()),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  occurredAt: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
});

const eventResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: eventLogSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface GetEventRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getEventRoute: FastifyPluginCallback<GetEventRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof eventIdParamsSchema.static;
    Querystring: typeof piiLevelQuerySchema.static;
  }>({
    url: '/:id',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event by ID',
      description: 'Retrieves a specific event by its ID.',
      tags: ['Events'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: eventIdParamsSchema,
      querystring: piiLevelQuerySchema,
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
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;
      const { piiLevel } = request.query;

      // Execute use case through mediator
      const { event } = await mediator.execute('event.get', ctx, {
        id: new UUID(id),
        piiLevel: piiLevel as PIILevel,
      });

      return reply.send({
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
      });
    },
  });

  done();
};
