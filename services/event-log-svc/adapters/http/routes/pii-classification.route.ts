import type { IPIIClassificationService } from '@domain/interfaces/pii-classification-service';
import type { Resource } from '@intterra/authz';
import { describeResource, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import type { AuthenticatedRequest } from '../schemas/request.schema';
import { tenantHeaderSchema } from '../schemas/header.schema';
import { NotFoundError } from '@intterra/errors';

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
    Type.Union([
      Type.Literal('regex'),
      Type.Literal('ml_model'),
      Type.Literal('keyword'),
      Type.Literal('format'),
    ]),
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
    Type.Union([
      Type.Literal('regex'),
      Type.Literal('ml_model'),
      Type.Literal('keyword'),
      Type.Literal('format'),
    ]),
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

export function piiClassificationRoutes(
  fastify: FastifyInstance,
  piiClassificationService: IPIIClassificationService,
): void {
  // Create classification rule
  const createClassificationRuleRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof createClassificationRuleSchema.static;

      const rule = await piiClassificationService.createRule(
        {
          ...body,
          tenantId: resolvedTenantId.attributes.value,
          createdBy: principal.userId.attributes.value,
        },
        principal,
        resolvedTenantId,
      );

      return reply.code(201).send(rule);
    },
  };

  // Get classification rules
  const getClassificationRulesRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const query = request.query as typeof searchClassificationRulesSchema.static;

      const result = await piiClassificationService.getRules(query, principal, resolvedTenantId);

      return reply.send(result);
    },
  };

  // Get classification rule by ID
  const getClassificationRuleByIdRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      const rule = await piiClassificationService.getRuleById(id, principal, resolvedTenantId);

      if (!rule) {
        throw new NotFoundError(`Classification rule not found with id: ${id}`);
      }

      return reply.send(rule);
    },
  };

  // Update classification rule
  const updateClassificationRuleRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };
      const body = request.body as typeof updateClassificationRuleSchema.static;

      const rule = await piiClassificationService.updateRule(
        id,
        {
          ...body,
          updatedBy: principal.userId.attributes.value,
        },
        principal,
        resolvedTenantId,
      );

      return reply.send(rule);
    },
  };

  // Delete classification rule
  const deleteClassificationRuleRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      await piiClassificationService.deleteRule(id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  };

  // Classify data using rules
  const classifyDataRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof classifyDataSchema.static;

      const context: {
        eventType?: string;
        source?: string;
        tenantId: string;
      } = {
        tenantId: resolvedTenantId.attributes.value,
      };

      if (body.eventType != null) {
        context.eventType = body.eventType;
      }
      if (body.source != null) {
        context.source = body.source;
      }

      const classification = await piiClassificationService.classifyData(
        body.data,
        context,
        principal,
        resolvedTenantId,
      );

      return reply.send(classification);
    },
  };

  // Bulk classify multiple data sets
  const bulkClassifyRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-classification-rule', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { datasets } = request.body as {
        datasets: Array<{
          id: string;
          data: Record<string, unknown>;
          eventType?: string;
          source?: string;
        }>;
      };

      const results = [];
      let datasetsWithPII = 0;
      let highRiskDatasets = 0;
      let totalRisk = 0;

      for (const dataset of datasets) {
        const datasetContext: {
          eventType?: string;
          source?: string;
          tenantId: string;
        } = {
          tenantId: resolvedTenantId.attributes.value,
        };

        if (dataset.eventType != null) {
          datasetContext.eventType = dataset.eventType;
        }
        if (dataset.source != null) {
          datasetContext.source = dataset.source;
        }

        const classification = await piiClassificationService.classifyData(
          dataset.data,
          datasetContext,
          principal,
          resolvedTenantId,
        );

        results.push({
          id: dataset.id,
          ...classification,
        });

        if (classification.piiFields.length > 0) {
          datasetsWithPII++;
        }
        if (classification.overallRisk >= 70) {
          highRiskDatasets++;
        }
        totalRisk += classification.overallRisk;
      }

      const summary = {
        totalDatasets: datasets.length,
        datasetsWithPII,
        highRiskDatasets,
        averageRiskScore: datasets.length > 0 ? totalRisk / datasets.length : 0,
      };

      return reply.send({ results, summary });
    },
  };

  // Register routes
  fastify.route(createClassificationRuleRoute);
  fastify.route(getClassificationRulesRoute);
  fastify.route(getClassificationRuleByIdRoute);
  fastify.route(updateClassificationRuleRoute);
  fastify.route(deleteClassificationRuleRoute);
  fastify.route(classifyDataRoute);
  fastify.route(bulkClassifyRoute);
}
