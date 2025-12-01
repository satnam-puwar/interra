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
import type { PIIDetectionMethod, PIIMaskingStrategy, PIIType } from '@domain/entities';

const updateClassificationRuleSchema = Type.Object({
  ruleName: Type.Optional(Type.String({ maxLength: 200 })),
  description: Type.Optional(Type.String()),
  fieldPattern: Type.Optional(Type.String()),
  valuePattern: Type.Optional(Type.String()),
  piiType: Type.Optional(Type.String({ maxLength: 100 })),
  sensitivityLevel: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
  detectionMethod: Type.Optional(Type.String()),
  maskingStrategy: Type.Optional(Type.String()),
  appliesToServices: Type.Optional(Type.Array(Type.String())),
  appliesToEventTypes: Type.Optional(Type.Array(Type.String())),
  confidenceThreshold: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
  priority: Type.Optional(Type.Number()),
});

const classificationRuleSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  ruleName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  fieldPattern: Type.String(),
  valuePattern: Type.Union([Type.String(), Type.Null()]),
  piiType: Type.String(),
  sensitivityLevel: Type.Number(),
  detectionMethod: Type.Union([Type.String(), Type.Null()]),
  maskingStrategy: Type.Union([Type.String(), Type.Null()]),
  appliesToServices: Type.Union([Type.Array(Type.String()), Type.Null()]),
  appliesToEventTypes: Type.Union([Type.Array(Type.String()), Type.Null()]),
  confidenceThreshold: Type.Union([Type.Number(), Type.Null()]),
  priority: Type.Number(),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
  updatedAt: Type.String({ format: 'date-time' }),
  updatedBy: Type.String(),
});

const classificationRuleResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: classificationRuleSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface UpdateClassificationRuleRouteOptions {
  mediator: EventLogServiceMediator;
}

export const updateClassificationRuleRoute: FastifyPluginCallbackTypebox<UpdateClassificationRuleRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: {
      id: string;
    };
    Body: typeof updateClassificationRuleSchema.static;
  }>({
    url: '/rules/:id',
    method: 'PATCH',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update PII classification rule',
      description: 'Updates an existing PII classification rule.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      body: updateClassificationRuleSchema,
      response: {
        200: classificationRuleResponseSchema,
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
            action: 'pii-classification:update',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;
      const { body } = request;

      const { rule } = await mediator.execute('pii-classification.update-rule', ctx, {
        id: new UUID(id),
        updates: {
          ruleName: body.ruleName,
          description: body.description,
          fieldPattern: body.fieldPattern,
          valuePattern: body.valuePattern,
          piiType: body.piiType as PIIType,
          sensitivityLevel: body.sensitivityLevel,
          detectionMethod: body.detectionMethod as PIIDetectionMethod,
          maskingStrategy: body.maskingStrategy as PIIMaskingStrategy,
          appliesToServices: body.appliesToServices,
          appliesToEventTypes: body.appliesToEventTypes,
          confidenceThreshold: body.confidenceThreshold,
          priority: body.priority,
        },
      });

      return reply.send({
        success: true,
        data: {
          id: rule.id.attributes.value,
          tenantId: rule.attributes.tenantId.attributes.value,
          ruleName: rule.attributes.ruleName,
          description: rule.attributes.description,
          fieldPattern: rule.attributes.fieldPattern,
          valuePattern: rule.attributes.valuePattern,
          piiType: rule.attributes.piiType,
          sensitivityLevel: rule.attributes.sensitivityLevel,
          detectionMethod: rule.attributes.detectionMethod,
          maskingStrategy: rule.attributes.maskingStrategy,
          appliesToServices: rule.attributes.appliesToServices,
          appliesToEventTypes: rule.attributes.appliesToEventTypes,
          confidenceThreshold: rule.attributes.confidenceThreshold,
          priority: rule.attributes.priority,
          isActive: rule.attributes.isActive,
          createdAt: rule.createdAt.toISOString(),
          createdBy: rule.createdBy.attributes.value,
          updatedAt: rule.updatedAt.toISOString(),
          updatedBy: rule.updatedBy.attributes.value,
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
