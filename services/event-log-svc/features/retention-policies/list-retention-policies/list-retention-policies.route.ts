import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@src/adapters/http/schemas/header.schema';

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

const retentionPolicyListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(retentionPolicySchema),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
    total: Type.Number(),
    page: Type.Number(),
    pageSize: Type.Number(),
  }),
});

export interface ListRetentionPoliciesRouteOptions {
  mediator: EventLogServiceMediator;
}

export const listRetentionPoliciesRoute: FastifyPluginCallback<ListRetentionPoliciesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: {
      policyName?: string;
      legalBasis?: string;
      appliesToService?: string;
      appliesToEventType?: string;
      isActive?: boolean;
      isDefault?: boolean;
      page?: number;
      pageSize?: number;
    };
  }>({
    url: '/',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'List retention policies',
      description: 'Lists retention policies with optional filtering.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        policyName: Type.Optional(Type.String()),
        legalBasis: Type.Optional(Type.String()),
        appliesToService: Type.Optional(Type.String()),
        appliesToEventType: Type.Optional(Type.String()),
        isActive: Type.Optional(Type.Boolean()),
        isDefault: Type.Optional(Type.Boolean()),
        page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
        pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
      }),
      response: {
        200: retentionPolicyListResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'retention-policy:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { query } = request;

      const { policies, total, page, pageSize } = await mediator.execute('retention-policy.list', ctx, {
        policyName: query.policyName,
        legalBasis: query.legalBasis,
        appliesToService: query.appliesToService,
        appliesToEventType: query.appliesToEventType,
        isActive: query.isActive,
        isDefault: query.isDefault,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });

      return reply.send({
        success: true,
        data: policies.map((policy) => ({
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
