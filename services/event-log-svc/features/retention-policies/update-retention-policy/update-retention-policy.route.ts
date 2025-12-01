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

const updateRetentionPolicySchema = Type.Object({
  policyName: Type.Optional(Type.String({ maxLength: 200 })),
  description: Type.Optional(Type.String()),
  retentionPeriodDays: Type.Optional(Type.Number({ minimum: 1 })),
  piiRetentionPeriodDays: Type.Optional(Type.Number({ minimum: 1 })),
  legalBasis: Type.Optional(Type.String({ maxLength: 200 })),
  appliesToServices: Type.Optional(Type.Array(Type.String())),
  appliesToEventTypes: Type.Optional(Type.Array(Type.String())),
  autoDeleteEnabled: Type.Optional(Type.Boolean()),
});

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

export interface UpdateRetentionPolicyRouteOptions {
  mediator: EventLogServiceMediator;
}

export const updateRetentionPolicyRoute: FastifyPluginCallbackTypebox<UpdateRetentionPolicyRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: {
      id: string;
    };
    Body: typeof updateRetentionPolicySchema.static;
  }>({
    url: '/:id',
    method: 'PATCH',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update retention policy',
      description: 'Updates an existing retention policy.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      body: updateRetentionPolicySchema,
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
      const { body } = request;

      const { policy } = await mediator.execute('retention-policy.update', ctx, {
        id: new UUID(id),
        ...body,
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
