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
import { tenantHeaderSchema } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';

const eventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID',
  }),
});

const deleteResponseSchema = Type.Object({
  success: Type.Literal(true),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface DeactivateEventTypeRouteOptions {
  mediator: EventLogServiceMediator;
}

export const deactivateEventTypeRoute: FastifyPluginCallbackTypebox<DeactivateEventTypeRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof eventTypeIdParamsSchema.static;
  }>({
    url: '/:id',
    method: 'DELETE',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Deactivate an event type',
      description: 'Deactivates an existing event type (soft delete).',
      tags: ['Event Types'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: eventTypeIdParamsSchema,
      response: {
        200: deleteResponseSchema,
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
            action: 'event-type:delete',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-type', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;

      // Execute use case through mediator
      await mediator.execute('event-type.deactivate', ctx, { id: new UUID(id) });

      return reply.send({
        success: true,
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: new UUID().attributes.value,
        },
      });
    },
  });

  done();
};
