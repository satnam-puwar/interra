import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@src/adapters/http/schemas/header.schema';
import { UUID } from '@intterra/shared-domain/value-objects';

const retentionPolicySchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  policyName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  retentionPeriodDays: Type.Number(),
  piiRetentionPeriodDays: Type.Union([Type.Number(), Type.Null()]),
  legalBasis: Type.Union([Type.String(), Type.Null()]),
  appliesToServices: Type.Union([Type.Array(Type.String()), Type.Null()]),
  appliesToEventTypes: Type.Union([Type.Array(Type.String()), Type.Null()]),
  autoDeleteEnabled: Type.Boolean(),
  isDefault: Type.Boolean(),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
  updatedAt: Type.String({ format: 'date-time' }),
  updatedBy: Type.String(),
});

const retentionPolicyResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: retentionPolicySchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface SetDefaultRetentionPolicyRouteOptions {
  mediator: EventLogServiceMediator;
}

export const setDefaultRetentionPolicyRoute: FastifyPluginCallback<SetDefaultRetentionPolicyRouteOptions> = (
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

      const { policy } = await mediator.execute('retention-policy.set-default', ctx, {
        policyId: new UUID(id),
      });

      return reply.send({
        success: true,
        data: {
          id: policy.id.attributes.value,
          tenantId: policy.attributes.tenantId.attributes.value,
          policyName: policy.attributes.policyName,
          description: policy.attributes.description,
          retentionPeriodDays: policy.attributes.retentionPeriodDays,
          piiRetentionPeriodDays: policy.attributes.piiRetentionPeriodDays,
          legalBasis: policy.attributes.legalBasis,
          appliesToServices: policy.attributes.appliesToServices,
          appliesToEventTypes: policy.attributes.appliesToEventTypes,
          autoDeleteEnabled: policy.attributes.autoDeleteEnabled,
          isDefault: policy.attributes.isDefault,
          isActive: policy.attributes.isActive,
          createdAt: policy.createdAt.toISOString(),
          createdBy: policy.createdBy.attributes.value,
          updatedAt: policy.updatedAt.toISOString(),
          updatedBy: policy.updatedBy.attributes.value,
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
