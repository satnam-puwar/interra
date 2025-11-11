import type { IPIIClassificationService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { describeResource, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { tenantHeaderSchema } from '../schemas/header.schema';

// Request/Response schemas
const createClassificationRuleSchema = Type.Object({
  ruleName: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 1000 })),
  fieldPattern: Type.String(),
  valuePattern: Type.Optional(Type.String()),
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
  sensitivityLevel: Type.Number({ minimum: 1, maximum: 5 }),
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
  appliesToServices: Type.Optional(Type.Array(Type.String())),
  appliesToEventTypes: Type.Optional(Type.Array(Type.String())),
  confidenceThreshold: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
  priority: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
});

const updateClassificationRuleSchema = Type.Partial(createClassificationRuleSchema);

const searchClassificationRulesSchema = Type.Object({
  ruleName: Type.Optional(Type.String()),
  piiType: Type.Optional(
    Type.Union([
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
  ),
  sensitivityLevel: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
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
  isActive: Type.Optional(Type.Boolean()),
  appliesToService: Type.Optional(Type.String()),
  appliesToEventType: Type.Optional(Type.String()),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  cursor: Type.Optional(Type.String()),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});

const classifyDataSchema = Type.Object({
  data: Type.Record(Type.String(), Type.Any()),
  eventType: Type.Optional(Type.String()),
  source: Type.Optional(Type.String()),
});

export interface PIIClassificationRoutesOptions {
  piiClassificationService: IPIIClassificationService;
}

export const piiClassificationRoutes: FastifyPluginCallback<PIIClassificationRoutesOptions> = (fastify, opts, done) => {
  const { piiClassificationService } = opts;

  // Create classification rule
  fastify.route<{ Body: typeof createClassificationRuleSchema.static }>({
    method: 'POST',
    url: '/pii-classification-rules',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Create PII Classification Rule',
      description: 'Creates a new PII classification rule for the tenant.',
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: createClassificationRuleSchema,
      response: {
        201: Type.Object({
          id: Type.String(),
          tenantId: Type.String(),
          ruleName: Type.String(),
          classificationLevel: Type.String(),
          dataCategory: Type.String(),
          isActive: Type.Boolean(),
          priority: Type.Number(),
          createdAt: Type.String({ format: 'date-time' }),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:create',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;

      const rule = await piiClassificationService.createRule(body, principal, resolvedTenantId);

      return reply.code(201).send({
        id: rule.id.attributes.value,
        tenantId: rule.attributes.tenantId.attributes.value,
        ruleName: rule.attributes.ruleName,
        classificationLevel: rule.attributes.sensitivityLevel.toString(),
        dataCategory: rule.attributes.piiType,
        isActive: rule.attributes.isActive,
        priority: rule.attributes.priority,
        createdAt: rule.createdAt.toISOString(),
      });
    },
  });

  // Get classification rules
  fastify.route<{ Querystring: typeof searchClassificationRulesSchema.static }>({
    method: 'GET',
    url: '/pii-classification-rules',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Classification Rules',
      description: 'Retrieves a list of PII classification rules based on query parameters.',
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      querystring: searchClassificationRulesSchema,
      headers: tenantHeaderSchema,
      response: {
        200: Type.Object({
          items: Type.Array(
            Type.Object({
              id: Type.String(),
              tenantId: Type.String(),
              ruleName: Type.String(),
              description: Type.Optional(Type.String()),
              fieldPatterns: Type.Array(Type.String()),
              classificationLevel: Type.String(),
              dataCategory: Type.String(),
              legalBasis: Type.Optional(Type.String()),
              retentionPolicyId: Type.Optional(Type.String()),
              isActive: Type.Boolean(),
              priority: Type.Number(),
              createdAt: Type.String({ format: 'date-time' }),
            }),
          ),
          totalCount: Type.Number(),
          hasNextPage: Type.Boolean(),
          nextCursor: Type.Optional(Type.String()),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { query } = request;

      const result = await piiClassificationService.getRules(query, principal, resolvedTenantId);

      return reply.send({
        items: result.items.map(rule => ({
          id: rule.id.attributes.value,
          tenantId: rule.attributes.tenantId.attributes.value,
          ruleName: rule.attributes.ruleName,
          description: rule.attributes.description ?? undefined,
          fieldPatterns: [rule.attributes.fieldPattern],
          classificationLevel: rule.attributes.sensitivityLevel.toString(),
          dataCategory: rule.attributes.piiType,
          legalBasis: undefined,
          retentionPolicyId: undefined,
          isActive: rule.attributes.isActive,
          priority: rule.attributes.priority,
          createdAt: rule.createdAt.toISOString(),
        })),
        totalCount: result.totalCount,
        hasNextPage: result.hasNextPage,
        nextCursor: result.nextCursor,
      });
    },
  });

  // Get classification rule by ID
  fastify.route<{ Params: { id: string } }>({
    method: 'GET',
    url: '/pii-classification-rules/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Classification Rule by ID',
      description: 'Retrieves a specific PII classification rule by its ID.',
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { params } = request;

      const rule = await piiClassificationService.getRuleById(params.id, principal, resolvedTenantId);

      if (!rule) {
        throw new NotFoundError(`PII classification rule not found with id: ${params.id}`);
      }

      return reply.send({
        id: rule.id.attributes.value,
        tenantId: rule.attributes.tenantId.attributes.value,
        ruleName: rule.attributes.ruleName,
        description: rule.attributes.description ?? undefined,
        fieldPattern: rule.attributes.fieldPattern,
        valuePattern: rule.attributes.valuePattern ?? undefined,
        piiType: rule.attributes.piiType,
        sensitivityLevel: rule.attributes.sensitivityLevel,
        detectionMethod: rule.attributes.detectionMethod,
        maskingStrategy: rule.attributes.maskingStrategy,
        appliesToServices: rule.attributes.appliesToServices ?? undefined,
        appliesToEventTypes: rule.attributes.appliesToEventTypes ?? undefined,
        confidenceThreshold: rule.attributes.confidenceThreshold ?? undefined,
        isActive: rule.attributes.isActive,
        priority: rule.attributes.priority,
        createdAt: rule.createdAt.toISOString(),
        createdBy: rule.createdBy.attributes.value,
        updatedAt: rule.updatedAt.toISOString(),
        updatedBy: rule.updatedBy.attributes.value,
      });
    },
  });

  // Update classification rule
  fastify.route<{ Params: { id: string }; Body: typeof updateClassificationRuleSchema.static }>({
    method: 'PUT',
    url: '/pii-classification-rules/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update PII Classification Rule',
      description: 'Updates a specific PII classification rule by its ID.',
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      body: updateClassificationRuleSchema,
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:update',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { params, body } = request;

      const rule = await piiClassificationService.updateRule(params.id, body, principal, resolvedTenantId);

      return reply.send({
        id: rule.id.attributes.value,
        tenantId: rule.attributes.tenantId.attributes.value,
        ruleName: rule.attributes.ruleName,
        description: rule.attributes.description ?? undefined,
        fieldPattern: rule.attributes.fieldPattern,
        valuePattern: rule.attributes.valuePattern ?? undefined,
        piiType: rule.attributes.piiType,
        sensitivityLevel: rule.attributes.sensitivityLevel,
        detectionMethod: rule.attributes.detectionMethod,
        maskingStrategy: rule.attributes.maskingStrategy,
        appliesToServices: rule.attributes.appliesToServices ?? undefined,
        appliesToEventTypes: rule.attributes.appliesToEventTypes ?? undefined,
        confidenceThreshold: rule.attributes.confidenceThreshold ?? undefined,
        isActive: rule.attributes.isActive,
        priority: rule.attributes.priority,
        createdAt: rule.createdAt.toISOString(),
        createdBy: rule.createdBy.attributes.value,
        updatedAt: rule.updatedAt.toISOString(),
        updatedBy: rule.updatedBy.attributes.value,
      });
    },
  });

  // Delete classification rule
  fastify.route<{ Params: { id: string } }>({
    method: 'DELETE',
    url: '/pii-classification-rules/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Delete PII Classification Rule',
      description: 'Deletes a specific PII classification rule by its ID.',
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:delete',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { params } = request;

      await piiClassificationService.deleteRule(params.id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  });

  // Classify data using rules
  fastify.route<{ Body: typeof classifyDataSchema.static }>({
    method: 'POST',
    url: '/pii-classification/classify',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Classify Data for PII',
      description: "Classifies the provided data for PII using the tenant's classification rules.",
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: classifyDataSchema,
      response: {
        200: Type.Object({
          piiFields: Type.Array(
            Type.Object({
              fieldPath: Type.String(),
              classificationLevel: Type.String(),
              dataCategory: Type.String(),
              confidence: Type.Number(),
              appliedRuleId: Type.String(),
              ruleName: Type.String(),
            }),
          ),
          overallRisk: Type.Number(),
          recommendedRetentionPolicyId: Type.Optional(Type.String()),
          complianceRequirements: Type.Array(Type.String()),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:classify',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;

      const context: { eventType?: string; source?: string; tenantId: string } = {
        tenantId: resolvedTenantId.attributes.value,
      };
      if (body.eventType != null) context.eventType = body.eventType;
      if (body.source != null) context.source = body.source;

      const result = await piiClassificationService.classifyData(body.data, context, principal, resolvedTenantId);

      return reply.send({
        piiFields: result.piiFields,
        overallRisk: result.overallRisk,
        recommendedRetentionPolicyId: result.recommendedRetentionPolicyId,
        complianceRequirements: result.complianceRequirements,
      });
    },
  });

  // Bulk classify multiple data sets
  fastify.route<{
    Body: {
      datasets: Array<{
        id: string;
        data: Record<string, unknown>;
        eventType?: string;
        source?: string;
      }>;
    };
  }>({
    method: 'POST',
    url: '/pii-classification/bulk-classify',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Bulk Classify Data Sets for PII',
      description: "Classifies multiple data sets for PII using the tenant's classification rules.",
      tags: ['PII Classification'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: Type.Object({
        datasets: Type.Array(
          Type.Object({
            id: Type.String(),
            data: Type.Record(Type.String(), Type.Any()),
            eventType: Type.Optional(Type.String()),
            source: Type.Optional(Type.String()),
          }),
        ),
      }),
      response: {
        200: Type.Object({
          results: Type.Array(
            Type.Object({
              id: Type.String(),
              piiFields: Type.Array(
                Type.Object({
                  fieldPath: Type.String(),
                  classificationLevel: Type.String(),
                  dataCategory: Type.String(),
                  confidence: Type.Number(),
                  appliedRuleId: Type.String(),
                  ruleName: Type.String(),
                }),
              ),
              overallRisk: Type.Number(),
              recommendedRetentionPolicyId: Type.Optional(Type.String()),
              complianceRequirements: Type.Array(Type.String()),
            }),
          ),
          summary: Type.Object({
            totalDatasets: Type.Number(),
            datasetsWithPII: Type.Number(),
            highRiskDatasets: Type.Number(),
            averageRiskScore: Type.Number(),
          }),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-classification-rule:classify',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;

      const results = await Promise.all(
        body.datasets.map(async dataset => {
          const context: { eventType?: string; source?: string; tenantId: string } = {
            tenantId: resolvedTenantId.attributes.value,
          };
          if (dataset.eventType != null) context.eventType = dataset.eventType;
          if (dataset.source != null) context.source = dataset.source;

          const classificationResult = await piiClassificationService.classifyData(
            dataset.data,
            context,
            principal,
            resolvedTenantId,
          );

          return {
            id: dataset.id,
            ...classificationResult,
          };
        }),
      );

      const datasetsWithPII = results.filter(r => r.piiFields.length > 0).length;
      const highRiskDatasets = results.filter(r => r.overallRisk >= 70).length;
      const averageRiskScore = results.reduce((sum, r) => sum + r.overallRisk, 0) / results.length;

      return reply.send({
        results,
        summary: {
          totalDatasets: body.datasets.length,
          datasetsWithPII,
          highRiskDatasets,
          averageRiskScore,
        },
      });
    },
  });

  done();
};
