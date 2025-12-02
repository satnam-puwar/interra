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

const classificationRuleSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  ruleName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  fieldPattern: Type.String(),
  valuePattern: Type.Union([Type.String(), Type.Null()]),
  piiType: Type.Union([
    Type.Literal('email'),
    Type.Literal('phone'),
    Type.Literal('ssn'),
    Type.Literal('credit_card'),
    Type.Literal('address'),
    Type.Literal('name'),
    Type.Literal('date_of_birth'),
    Type.Literal('government_id'),
    Type.Literal('financial_account'),
    Type.Literal('health_record'),
    Type.Literal('biometric'),
    Type.Literal('ip_address'),
    Type.Literal('device_id'),
    Type.Literal('location'),
    Type.Literal('other'),
  ]),
  sensitivityLevel: Type.Number(),
  detectionMethod: Type.Optional(
    Type.Union([Type.Literal('regex'), Type.Literal('ml_model'), Type.Literal('keyword'), Type.Literal('format')]),
  ),
  maskingStrategy: Type.Optional(
    Type.Union([
      Type.Literal('redact'),
      Type.Literal('hash'),
      Type.Literal('tokenize'),
      Type.Literal('encrypt'),
      Type.Literal('anonymize'),
    ]),
  ),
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

export interface GetClassificationRuleRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getClassificationRuleRoute: FastifyPluginCallbackTypebox<GetClassificationRuleRouteOptions> = (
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
    url: '/rules/:id',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII classification rule',
      description: 'Retrieves a PII classification rule by its ID.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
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
            action: 'pii-classification:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { id } = request.params;

      const rule = await mediator.execute('pii-classification.get-rule', ctx, {
        id: new UUID(id),
      });

      return reply.code(201).send({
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
