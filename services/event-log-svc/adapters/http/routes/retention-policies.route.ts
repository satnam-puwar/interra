import type { IRetentionPolicyService } from '@domain/interfaces/retention-policy-service';
import type { Resource } from '@intterra/authz';
import { describeResource, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import type { AuthenticatedRequest } from '../schemas/request.schema';
import { tenantHeaderSchema } from '../schemas/header.schema';
import { NotFoundError } from '@intterra/errors';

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

export function retentionPoliciesRoutes(
  fastify: FastifyInstance,
  retentionPolicyService: IRetentionPolicyService,
): void {
  // Create retention policy
  const createRetentionPolicyRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof createRetentionPolicySchema.static;

      const policy = await retentionPolicyService.createPolicy(
        {
          ...body,
          tenantId: resolvedTenantId.attributes.value,
          createdBy: principal.userId.attributes.value,
        },
        principal,
        resolvedTenantId,
      );

      return reply.code(201).send(policy);
    },
  };

  // Get retention policies
  const getRetentionPoliciesRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const query = request.query as typeof searchRetentionPoliciesSchema.static;

      const result = await retentionPolicyService.getPolicies(query, principal, resolvedTenantId);

      return reply.send(result);
    },
  };

  // Get retention policy by ID
  const getRetentionPolicyByIdRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      const policy = await retentionPolicyService.getPolicyById(id, principal, resolvedTenantId);

      if (!policy) {
        throw new NotFoundError(`Retention policy not found with id: ${id}`);
      }

      return reply.send(policy);
    },
  };

  // Update retention policy
  const updateRetentionPolicyRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };
      const body = request.body as typeof updateRetentionPolicySchema.static;

      const policy = await retentionPolicyService.updatePolicy(
        id,
        {
          ...body,
          updatedBy: principal.userId.attributes.value,
        },
        principal,
        resolvedTenantId,
      );

      return reply.send(policy);
    },
  };

  // Set as default policy
  const setAsDefaultRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      await retentionPolicyService.setAsDefault(id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  };

  // Delete retention policy
  const deleteRetentionPolicyRoute: RouteOptions = {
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
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'retention-policy', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      await retentionPolicyService.deletePolicy(id, principal, resolvedTenantId);

      return reply.code(204).send();
    },
  };

  // Register routes
  fastify.route(createRetentionPolicyRoute);
  fastify.route(getRetentionPoliciesRoute);
  fastify.route(getRetentionPolicyByIdRoute);
  fastify.route(updateRetentionPolicyRoute);
  fastify.route(setAsDefaultRoute);
  fastify.route(deleteRetentionPolicyRoute);
}
