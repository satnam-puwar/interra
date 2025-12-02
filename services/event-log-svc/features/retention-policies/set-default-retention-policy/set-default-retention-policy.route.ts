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
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';

const retentionPolicyResponseSchema = Type.Object({
  success: Type.Literal(true),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface SetDefaultRetentionPolicyRouteOptions {
  mediator: EventLogServiceMediator;
}

export const setDefaultRetentionPolicyRoute: FastifyPluginCallbackTypebox<SetDefaultRetentionPolicyRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: {
      id: string;
    };
  }>({
    url: '/:id/set-default',
    method: 'POST',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Set retention policy as default',
      description: 'Sets the specified retention policy as the default for the tenant.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      response: {
        200: retentionPolicyResponseSchema,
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
            action: 'retention-policy:update',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;

      const { success } = await mediator.execute('retention-policy.set-default', ctx, {
        id: new UUID(id),
      });

      return reply.send({
        success,
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      });
    },
  });

  done();
};
