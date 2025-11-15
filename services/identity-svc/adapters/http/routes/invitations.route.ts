import {
  transformInvitationToDTO,
  transformUserInvitationListToDTO,
  transformIntoInvitationDetailsDTO,
} from '@app/dtos/invitation';
import { describeResource, errorResponseSchemas, tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import type { UserInvitationRepoQuery } from '@domain/interfaces';
import { NotFoundError } from '@intterra/errors';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

// Schemas
const invitationResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    purpose: Type.Union([Type.String(), Type.Null()]),
    token: Type.String(),
    invitationUrl: Type.String(),
    targetAudience: Type.String(),
    expiresAt: Type.String({ format: 'date-time' }),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    revokedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    lastUsedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    roleIds: Type.Array(Type.String({ format: 'uuid' })),
    groupIds: Type.Array(Type.String({ format: 'uuid' })),
  }),
});

const userInvitationApiQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),

  // Sorting
  sortBy: Type.Optional(Type.Union([Type.Literal('expiresAt'), Type.Literal('createdAt'), Type.Literal('lastUsedAt')])),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(
    Type.Array(Type.Union([Type.Literal('pending'), Type.Literal('revoked'), Type.Literal('expired')])),
  ),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),

  // Search
  search: Type.Optional(Type.String({ minLength: 1 })),
});

// it will be same as UserInvitationListResponseDTO mentioned in the app/dtos/invitation.ts
const userInvitationApiResponseSchema = Type.Object({
  userInvitations: Type.Array(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      attributes: Type.Object({
        tenantId: Type.String({ format: 'uuid' }),
        purpose: Type.Union([Type.String(), Type.Null()]),
        token: Type.String(),
        targetAudience: Type.Union([
          Type.Literal('MY_AGENCY_USERS'),
          Type.Literal('EXTERNAL_INTERRA_USERS'),
          Type.Literal('ANY_AUTHENTICATED_USER'),
        ]),
        expiresAt: Type.String({ format: 'date-time' }),
        revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
        revokedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
        lastUsedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
        createdAt: Type.String({ format: 'date-time' }),
        roles: Type.Array(
          Type.Object({
            id: Type.String({ format: 'uuid' }),
            name: Type.String(),
            description: Type.Union([Type.String(), Type.Null()]),
          }),
        ),
        groups: Type.Array(
          Type.Object({
            id: Type.String({ format: 'uuid' }),
            name: Type.String(),
            description: Type.Union([Type.String(), Type.Null()]),
          }),
        ),
        link: Type.String({ format: 'uri' }),
      }),
    }),
  ),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
  }),
  analytics: Type.Object({
    totalInvitations: Type.Integer({ minimum: 0 }),
    active: Type.Integer({ minimum: 0 }),
    revoked: Type.Integer({ minimum: 0 }),
    expired: Type.Integer({ minimum: 0 }),
    expiring: Type.Integer({ minimum: 0 }),
    unused: Type.Integer({ minimum: 0 }),
    totalUsers: Type.Integer({ minimum: 0 }),
  }),
});

// Single invitation details response schema for GET /invitations/:id
const invitationDetailsResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    purpose: Type.Union([Type.String(), Type.Null()]),
    token: Type.String(),
    targetAudience: Type.Union([
      Type.Literal('MY_AGENCY_USERS'),
      Type.Literal('EXTERNAL_INTERRA_USERS'),
      Type.Literal('ANY_AUTHENTICATED_USER'),
    ]),
    expiresAt: Type.String({ format: 'date-time' }),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    lastUsedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    isDeleted: Type.Boolean(),
    roles: Type.Array(
      Type.Object({
        id: Type.String({ format: 'uuid' }),
        name: Type.String(),
        description: Type.Union([Type.String(), Type.Null()]),
      }),
    ),
    groups: Type.Array(
      Type.Object({
        id: Type.String({ format: 'uuid' }),
        name: Type.String(),
        description: Type.Union([Type.String(), Type.Null()]),
      }),
    ),
    analytics: Type.Object({
      totalUsage: Type.Integer({ minimum: 0 }),
      lastUsedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
      daysLeftToExpire: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
    }),
    recentUsages: Type.Array(
      Type.Object({
        usedAt: Type.String({ format: 'date-time' }),
        location: Type.Union([Type.String(), Type.Null()]),
        count: Type.Integer({ minimum: 0 }),
      }),
    ),
  }),
});

export const createInvitationSchema = Type.Object({
  purpose: Type.String({ minLength: 3, maxLength: 512 }),
  targetAudience: Type.Union([
    Type.Literal('MY_AGENCY_USERS'),
    Type.Literal('EXTERNAL_INTERRA_USERS'),
    Type.Literal('ANY_AUTHENTICATED_USER'),
  ]),
  expiresAt: Type.String({ format: 'date' }),
  roleIds: Type.Array(Type.String({ format: 'uuid' }), { minItems: 1, uniqueItems: true }),
  groupIds: Type.Array(Type.String({ format: 'uuid' }), { minItems: 1, uniqueItems: true }),
});

const exportInvitationResponseSchema = Type.Array(
  Type.Object({
    purpose: Type.Union([Type.String(), Type.Null()]),
    targetAudience: Type.Union([
      Type.Literal('MY_AGENCY_USERS'),
      Type.Literal('EXTERNAL_INTERRA_USERS'),
      Type.Literal('ANY_AUTHENTICATED_USER'),
    ]),
    expiresAt: Type.String({ format: 'date-time' }),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    lastUsedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
    isDeleted: Type.Boolean(),
    roles: Type.String(),
    groups: Type.String(),
  }),
);

//*****************************Routes start from here************ */
const invitationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { invitationService } = fastify.diContainer;
  // create invitation link
  fastify.post<{
    Body: Static<typeof createInvitationSchema>;
    Reply: Static<typeof invitationResponseSchema>;
  }>(
    '/',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Create user invitations',
        description:
          'Create an invitation link that can be shared with users to join the tenant. The invitation link can be configured with specific roles and groups, and it expires after a set duration.',
        body: createInvitationSchema,
        response: {
          201: invitationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'invitations:create',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;
      const { principal } = req;

      const invitationPayload = {
        tenantId: principal.tenantId.attributes.value,
        targetAudience: payload.targetAudience,
        expiresAt: payload.expiresAt,
        createdBy: principal.userId.attributes.value,
        updatedBy: principal.userId.attributes.value,
        purpose: payload.purpose,
        roleIds: payload.roleIds.map((id: string) => new UUID(id)),
        groupIds: payload.groupIds.map((id: string) => new UUID(id)),
      };

      const invitationResponse = await invitationService.createInvitationLink(invitationPayload);

      const invitationDTO = transformInvitationToDTO(
        invitationResponse.invitationData,
        invitationResponse.invitationUrl,
      );

      return reply.status(201).send(invitationDTO);
    },
  );

  // Get list of links and associated details for normal user invitations with analytics
  fastify.get<{ Querystring: Static<typeof userInvitationApiQuerySchema> }>(
    '/',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Get the list of user invitations for the tenant(Intterra users)',
        description:
          'Retrieve a list of user invitations accross all the tenants. The response includes details about each invitation, such as its purpose, target audience, expiration date, and associated roles and groups.',
        querystring: userInvitationApiQuerySchema,
        response: {
          200: userInvitationApiResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'invitations:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const queryParams = req.query;
      const { principal } = req;
      const { tenantId } = principal;

      const queryBuilder = new QueryBuilder({
        allowedSortFields: ['createdAt', 'lastUsedAt', 'expiresAt'],
        allowedFilterFields: ['status', 'roleIds', 'groupIds'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });

      const processedQuery = queryBuilder.addRequiredField('tenantId', tenantId.attributes.value).build(queryParams);

      const serviceQuery: UserInvitationRepoQuery = {
        tenantId: tenantId.attributes.value,
        pagination: {
          ...processedQuery.pagination,
          offset: (processedQuery.pagination.page - 1) * processedQuery.pagination.limit,
        },
        filters: processedQuery.filters,
        ...(queryParams.search != null && { search: queryParams.search }),
      };

      if (processedQuery.sort) {
        serviceQuery.sort = {
          field: processedQuery.sort.field as 'expiresAt' | 'createdAt' | 'lastUsedAt',
          direction: processedQuery.sort.direction,
        };
      }

      const result = await invitationService.getUserInvitations(serviceQuery);

      const transformedResult = transformUserInvitationListToDTO(result);

      return reply.status(200).send(transformedResult);
    },
  );

  // extend invitation link expiration
  fastify.post<{
    Body: { newExpiresAt: string; invitationIds: string[] };
    Reply: { message: string };
  }>(
    '/extend',
    {
      schema: {
        tags: ['Invitations'],
        summary: 'Extend the expiration of a user invitation link',
        description:
          'Extend the expiration date of an existing user invitation link. This allows the invitation to remain valid for a longer period, enabling users to join the tenant using the updated link.',
        body: Type.Object({
          newExpiresAt: Type.String({ format: 'date' }),
          invitationIds: Type.Array(Type.String({ format: 'uuid' }), {
            minItems: 1,
            uniqueItems: true,
            maxItems: 100,
          }),
        }),
        response: {
          200: Type.Object({ message: Type.String() }),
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
              action: 'invitations:extend',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { newExpiresAt, invitationIds } = req.body;
      const { principal } = req;
      const convertedInvitationIds = invitationIds.map(id => new UUID(id));

      // If all the invitation ids are valid and belong to the tenant, extend their expiration
      await invitationService.extendInvitationExpiration(new Date(newExpiresAt), convertedInvitationIds, principal);

      // Returning success so that FE can refetch the list to get updated data along with applied filters if any
      return reply.status(200).send({ message: 'Invitation expiration extended successfully' });
    },
  );

  // Revoke invitation links by their ids
  fastify.post<{
    Body: { invitationIds: string[] };
    Reply: { message: string };
  }>(
    '/revoke',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Invitations'],
        summary: 'Revoke user invitations by their IDs',
        description:
          'Revoke one or more user invitations using their unique IDs. Revoked invitations can no longer be used to join.',
        headers: tenantHeaderSchema,
        body: Type.Object({
          invitationIds: Type.Array(Type.String({ format: 'uuid' }), {
            minItems: 1,
            maxItems: 100,
            uniqueItems: true,
          }),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'invitations:revoke',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { invitationIds } = req.body;
      const { principal } = req;
      const { resolvedTenantId } = req;

      await invitationService.revokeInvitations(
        invitationIds.map(id => new UUID(id)),
        resolvedTenantId,
        principal,
      );

      return reply.status(200).send({ message: 'Invitations revoked successfully' });
    },
  );

  // Hard delete invitation links by their ids
  fastify.delete<{
    Body: { invitationIds: string[] };
    Reply: { message: string };
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Invitations'],
        summary: 'Delete user invitations by their IDs',
        description:
          'Permanently delete one or more user invitations using their unique IDs. This action is irreversible.',
        headers: tenantHeaderSchema,
        body: Type.Object({
          invitationIds: Type.Array(Type.String({ format: 'uuid' }), {
            minItems: 1,
            maxItems: 100,
            uniqueItems: true,
          }),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'invitations:delete',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { invitationIds } = req.body;
      const { principal } = req;
      const { resolvedTenantId } = req;

      await invitationService.deleteInvitations(
        invitationIds.map(id => new UUID(id)),
        resolvedTenantId,
        principal,
      );

      return reply.status(200).send({ message: 'Invitations deleted successfully' });
    },
  );

  // Get one invitation by its ID
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof invitationDetailsResponseSchema>;
  }>(
    '/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get a user invitation by ID',
        description:
          'Retrieve a specific user invitation using its unique ID. This endpoint returns detailed information about the invitation, including its purpose, target audience, expiration date, and associated roles and groups.',
        tags: ['Invitations'],
        headers: tenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: invitationDetailsResponseSchema,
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
              action: 'invitations:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const { principal } = req;
      const { resolvedTenantId } = req;
      const invitation = await invitationService.getInvitationById(new UUID(id), principal, resolvedTenantId);
      if (invitation === null) {
        throw new NotFoundError('Invitation not found');
      }
      return reply.status(200).send(transformIntoInvitationDetailsDTO(invitation));
    },
  );

  // An API to accept the user invitation by token by authenticated user
  fastify.post<{
    Body: { token: string };
    Reply: { message: string };
  }>(
    '/accept',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Invitations'],
        summary: 'Accept a user invitation using its token',
        description:
          'Accept a user invitation by providing its unique token. This action registers the authenticated user as a member of the tenant associated with the invitation.',
        headers: tenantHeaderSchema,
        body: Type.Object({
          token: Type.String(),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const { token } = req.body;
      const { principal, resolvedTenantId } = req;

      await invitationService.acceptInvitation(token, principal, resolvedTenantId);

      return reply.status(200).send({ message: 'Invitation accepted successfully' });
    },
  );

  fastify.get<{
    Querystring: {};
    Reply: Static<typeof exportInvitationResponseSchema>;
  }>(
    '/export',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Invitations'],
        summary: 'Export user invitations',
        description: 'Export all user invitations along with their necessary details.',
        headers: tenantHeaderSchema,
        querystring: Type.Object({}),
        response: {
          200: exportInvitationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'invitations:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'invitations', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { principal, resolvedTenantId } = req;

      const response = await invitationService.exportInvitations(resolvedTenantId, principal);

      const transformed = response.map(item => ({
        purpose: item.purpose ?? null,
        targetAudience: item.targetAudience,
        expiresAt: item.expiresAt !== null ? item.expiresAt.toISOString() : '',
        revokedAt: item.revokedAt !== null ? item.revokedAt.toISOString() : null,
        lastUsedAt: item.lastUsedAt !== null ? item.lastUsedAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        isDeleted: Boolean(item.isDeleted),
        roles: item.roles,
        groups: item.groups,
      }));

      reply.status(200).send(transformed);
    },
  );
};

export default invitationRoutes;
