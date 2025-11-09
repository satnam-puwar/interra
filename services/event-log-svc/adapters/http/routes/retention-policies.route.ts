import type { IRetentionPolicyService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { describeResource, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { tenantHeaderSchema } from '../schemas/header.schema';

// Request/Response schemas
const createRetentionPolicySchema = Type.Object({
  policyName: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 1000 })),
  retentionPeriodDays: Type.Number({ minimum: 1 }),
  piiRetentionPeriodDays: Type.Optional(Type.Number({ minimum: 1 })),
  legalBasis: Type.Optional(
    Type.Union([
      Type.Literal('consent'),
      Type.Literal('contract'),
      Type.Literal('legal_obligation'),
      Type.Literal('vital_interests'),
      Type.Literal('public_task'),
      Type.Literal('legitimate_interests'),
    ]),
  ),
  appliesToServices: Type.Optional(Type.Array(Type.String())),
  appliesToEventTypes: Type.Optional(Type.Array(Type.String())),
  autoDeleteEnabled: Type.Optional(Type.Boolean()),
  isDefault: Type.Optional(Type.Boolean()),
});

const updateRetentionPolicySchema = Type.Partial(createRetentionPolicySchema);

const searchRetentionPoliciesSchema = Type.Object({
  policyName: Type.Optional(Type.String()),
  legalBasis: Type.Optional(Type.String()),
  appliesToService: Type.Optional(Type.String()),
  appliesToEventType: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean()),
  isDefault: Type.Optional(Type.Boolean()),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  cursor: Type.Optional(Type.String()),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});

export interface RetentionPoliciesRoutesOptions {
  retentionPolicyService: IRetentionPolicyService;
}

export const retentionPoliciesRoutes: FastifyPluginCallback<RetentionPoliciesRoutesOptions> = (fastify, opts, done) => {
  const { retentionPolicyService } = opts;

  // Create retention policy
  fastify.route<{ Body: typeof createRetentionPolicySchema.static }>({
    method: 'POST',
    url: '/retention-policies',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Create Retention Policy',
      description: 'Creates a new retention policy for the tenant.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: createRetentionPolicySchema,
      response: {
        201: Type.Object({
          id: Type.String(),
          tenantId: Type.String(),
          policyName: Type.String(),
          retentionPeriodDays: Type.Number(),
          isDefault: Type.Boolean(),
          isActive: Type.Boolean(),
          createdAt: Type.String({ format: 'date-time' }),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'retention-policy:create',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { body } = request;

      const policy = await retentionPolicyService.createPolicy(body, principal, resolvedTenantId);

      return reply.code(201).send({
        id: policy.id.attributes.value,
        tenantId: policy.attributes.tenantId.attributes.value,
        policyName: policy.attributes.policyName,
        retentionPeriodDays: policy.attributes.retentionPeriodDays,
        isDefault: policy.attributes.isDefault,
        isActive: policy.attributes.isActive,
        createdAt: policy.createdAt.toISOString(),
      });
    },
  });

  // Get retention policies
  fastify.route<{ Querystring: typeof searchRetentionPoliciesSchema.static }>({
    method: 'GET',
    url: '/retention-policies',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get Retention Policies',
      description: 'Retrieves a list of retention policies for the tenant.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: searchRetentionPoliciesSchema,
      response: {
        200: Type.Object({
          items: Type.Array(
            Type.Object({
              id: Type.String(),
              tenantId: Type.String(),
              policyName: Type.String(),
              retentionPeriodDays: Type.Number(),
              isDefault: Type.Boolean(),
              isActive: Type.Boolean(),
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
            action: 'retention-policy:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { query } = request;

      const result = await retentionPolicyService.getPolicies(query, principal, resolvedTenantId);

      return reply.send({
        items: result.items.map(policy => ({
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
        nextCursor: result.nextCursor,
      });
    },
  });

  // Get retention policy by ID
  fastify.route<{ Params: { id: string } }>({
    method: 'GET',
    url: '/retention-policies/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get Retention Policy by ID',
      description: 'Retrieves a retention policy by its ID.',
      tags: ['Retention Policies'],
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
            action: 'retention-policy:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;

      const policy = await retentionPolicyService.getPolicyById(id, principal, resolvedTenantId);

      if (!policy) {
        throw new NotFoundError(`Retention policy with ID ${id} not found`);
      }

      return reply.send({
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
      });
    },
  });

  // Update retention policy
  fastify.route<{ Params: { id: string }; Body: typeof updateRetentionPolicySchema.static }>({
    method: 'PUT',
    url: '/retention-policies/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Update Retention Policy',
      description: 'Updates an existing retention policy.',
      tags: ['Retention Policies'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      body: updateRetentionPolicySchema,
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
      const { principal, resolvedTenantId } = request;
      const { params, body } = request;

      const policy = await retentionPolicyService.updatePolicy(params.id, body, principal, resolvedTenantId);

      return reply.send({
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
      });
    },
  });

  // Set as default policy
  fastify.route<{ Params: { id: string } }>({
    method: 'PUT',
    url: '/retention-policies/:id/set-default',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Set Retention Policy as Default',
      description: 'Sets a retention policy as the default policy for the tenant.',
      tags: ['Retention Policies'],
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
            action: 'retention-policy:update',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { params } = request;

      await retentionPolicyService.setAsDefault(params.id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  });

  // Delete retention policy
  fastify.route<{ Params: { id: string } }>({
    method: 'DELETE',
    url: '/retention-policies/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Delete Retention Policy',
      description: 'Deletes a retention policy by its ID.',
      tags: ['Retention Policies'],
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
            action: 'retention-policy:delete',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { params } = request;

      await retentionPolicyService.deletePolicy(params.id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  });

  done();
};
