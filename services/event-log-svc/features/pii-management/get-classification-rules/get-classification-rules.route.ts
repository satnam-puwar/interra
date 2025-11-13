import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@src/adapters/http/schemas/header.schema';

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

const classificationRuleListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(classificationRuleSchema),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
    total: Type.Number(),
    page: Type.Number(),
    pageSize: Type.Number(),
  }),
});

export interface GetClassificationRulesRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getClassificationRulesRoute: FastifyPluginCallback<GetClassificationRulesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: {
      ruleName?: string;
      piiType?: string;
      appliesToService?: string;
      appliesToEventType?: string;
      isActive?: boolean;
      page?: number;
      pageSize?: number;
    };
  }>({
    url: '/rules',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII classification rules',
      description: 'Lists PII classification rules with optional filtering.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        ruleName: Type.Optional(Type.String()),
        piiType: Type.Optional(Type.String()),
        appliesToService: Type.Optional(Type.String()),
        appliesToEventType: Type.Optional(Type.String()),
        isActive: Type.Optional(Type.Boolean()),
        page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
        pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
      }),
      response: {
        200: classificationRuleListResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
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
      const { query } = request;

      const { rules, total, page, pageSize } = await mediator.execute('pii-classification.get-rules', ctx, {
        ruleName: query.ruleName,
        piiType: query.piiType,
        appliesToService: query.appliesToService,
        appliesToEventType: query.appliesToEventType,
        isActive: query.isActive,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });

      return reply.send({
        success: true,
        data: rules.map((rule) => ({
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
        })),
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
          total,
          page,
          pageSize,
        },
      });
    },
  });

  done();
};
