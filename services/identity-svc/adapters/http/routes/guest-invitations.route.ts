import type { GuestInvitationServiceQuery } from '@domain/interfaces/invitation-service';
import {
  transformGuestInvitationResponseToDTO,
  transformGuestInvitationListToDTO,
  transformGuestInvitationToDetailsDTO,
  transformGuestInvitationExportToDTO,
} from '@app/dtos/invitation';
import { describeResource, errorResponseSchemas, tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { CreateGuestUserDTO } from '@app/dtos';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { NotFoundError, BadValueError } from '@intterra/errors';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';

export const createGuestInvitationSchema = Type.Object({
  emails: Type.Array(Type.String({ format: 'email' }), {
    minItems: 1,
    maxItems: 100,
    uniqueItems: true,
  }),
  linkExpiresAt: Type.String({ format: 'date' }),
  accountExpiresAt: Type.String({ format: 'date' }),
  purpose: Type.String({ minLength: 3, maxLength: 512 }),
  roleIds: Type.Array(Type.String({ format: 'uuid' }), {
    minItems: 1,
    uniqueItems: true,
    maxItems: 50,
  }),
  groupIds: Type.Array(Type.String({ format: 'uuid' }), {
    minItems: 1,
    uniqueItems: true,
    maxItems: 50,
  }),
});

const guestInvitationItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    email: Type.String({ format: 'email' }),
    token: Type.String(),
    linkExpiresAt: Type.String({ format: 'date-time' }),
    accountExpiresAt: Type.String({ format: 'date-time' }),
    purpose: Type.Optional(Type.String()),
    acceptedAt: Type.Optional(Type.String({ format: 'date-time' })),
    acceptedUserId: Type.Optional(Type.String({ format: 'uuid' })),
    revokedAt: Type.Optional(Type.String({ format: 'date-time' })),
    revokedBy: Type.Optional(Type.String({ format: 'uuid' })),
    roleIds: Type.Array(Type.String({ format: 'uuid' })),
    groupIds: Type.Array(Type.String({ format: 'uuid' })),
  }),
});

const guestInvitationResponseSchema = Type.Object({
  guestInvitations: Type.Array(guestInvitationItemSchema),
  invitationUrls: Type.Array(
    Type.Object({
      email: Type.String({ format: 'email' }),
      url: Type.String(),
    }),
  ),
});

// get the list of guest users invitations
const guestInvitationApiQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),

  // Sorting
  sortBy: Type.Optional(
    Type.Union([
      Type.Literal('email'),
      Type.Literal('createdAt'),
      Type.Literal('linkExpiresAt'),
      Type.Literal('accountExpiresAt'),
      Type.Literal('acceptedAt'),
    ]),
  ),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(
    Type.Array(
      Type.Union([Type.Literal('pending'), Type.Literal('accepted'), Type.Literal('revoked'), Type.Literal('expired')]),
    ),
  ),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  email: Type.Optional(Type.String({ format: 'email' })),

  // Search
  search: Type.Optional(Type.String({ minLength: 1 })),
});

const guestInvitationApiItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    email: Type.String({ format: 'email' }),
    purpose: Type.Union([Type.String(), Type.Null()]),
    linkExpiresAt: Type.String({ format: 'date-time' }),
    accountExpiresAt: Type.String({ format: 'date-time' }),
    status: Type.Union([
      Type.Literal('pending'),
      Type.Literal('accepted'),
      Type.Literal('revoked'),
      Type.Literal('expired'),
    ]),
    acceptedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    acceptedUserId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    revokedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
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
});

const guestInvitationApiResponseSchema = Type.Object({
  guestInvitations: Type.Array(guestInvitationApiItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
  }),
  analytics: Type.Object({
    totalInvitations: Type.Integer({ minimum: 0 }),
    pending: Type.Integer({ minimum: 0 }),
    accepted: Type.Integer({ minimum: 0 }),
    expired: Type.Integer({ minimum: 0 }),
  }),
});

// Guest user signup schema
const guestUserSignupSchema = Type.Object({
  firstName: Type.String({ minLength: 1 }),
  lastName: Type.String({ minLength: 1 }),
  password: Type.String({ minLength: 8 }),
  confirmPassword: Type.String({ minLength: 8 }),
  email: Type.String({ format: 'email', minLength: 1 }),
  username: Type.String({ minLength: 1 }),
  phoneNumber: Type.Optional(Type.String({ minLength: 1 })),
  title: Type.Optional(Type.String({ minLength: 1 })),
});

// Guest invitation extend expiry
const extendExpirySchema = Type.Object({
  invitationIds: Type.Array(Type.String({ format: 'uuid' }), {
    minItems: 1,
    uniqueItems: true,
  }),
  // Accept either date-only (YYYY-MM-DD) or datetime (YYYY-MM-DD HH:MM:SS or ISO)
  newExpiry: Type.String({
    format: 'date-time',
    description: 'New expiry as ISO 8601. Time-only values without timezone are treated as UTC.',
    examples: ['2025-12-31T10:00:00Z'],
  }),
});

// Single guest invitation details response schema for GET /invitations/guests/:id
export const guestInvitationDetailsResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    email: Type.String({ format: 'email' }),
    token: Type.String(),
    linkExpiresAt: Type.String({ format: 'date-time' }),
    accountExpiresAt: Type.String({ format: 'date-time' }),
    purpose: Type.Union([Type.String(), Type.Null()]),
    acceptedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    acceptedUserId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    revokedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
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
  }),
});

const exportGuestInvitationResponseSchema = Type.Array(
  Type.Object({
    id: Type.String({ format: 'uuid' }),
    email: Type.String({ format: 'email' }),
    linkExpiresAt: Type.String({ format: 'date-time' }),
    accountExpiresAt: Type.String({ format: 'date-time' }),
    purpose: Type.Optional(Type.String()),
    acceptedAt: Type.Optional(Type.String({ format: 'date-time' })),
    acceptedUserId: Type.Optional(Type.String({ format: 'uuid' })),
    revokedAt: Type.Optional(Type.String({ format: 'date-time' })),
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
    isDeleted: Type.Boolean(),
    roles: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
    groups: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  }),
);

//*****************************Routes start from here************ */
const guestInvitationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { invitationService } = fastify.diContainer;
  // create invitation links for guest users
  fastify.post<{
    Body: Static<typeof createGuestInvitationSchema>;
    Reply: Static<typeof guestInvitationResponseSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Create guest user invitations',
        description:
          'Create invitation links for multiple guest users by providing their email addresses. Each invitation link allows the recipient to register as a guest user within the tenant.',
        headers: tenantHeaderSchema,
        body: createGuestInvitationSchema,
        response: {
          201: guestInvitationResponseSchema,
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
              action: 'guest-invitation:create',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;
      const { userId } = req.principal;
      const { resolvedTenantId } = req;

      const guestInvitationPayload = {
        tenantId: resolvedTenantId.attributes.value,
        emails: payload.emails,
        linkExpiresAt: payload.linkExpiresAt,
        accountExpiresAt: payload.accountExpiresAt,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
        purpose: payload.purpose,
        roleIds: payload.roleIds.map((id: string) => new UUID(id)),
        groupIds: payload.groupIds.map((id: string) => new UUID(id)),
      };

      const guestInvitationResponse = await invitationService.createGuestInvitations(guestInvitationPayload);

      const responseDTO = transformGuestInvitationResponseToDTO(guestInvitationResponse);

      return reply.status(201).send(responseDTO);
    },
  );

  // Get invitation links for guest users with filtering, sorting, and pagination. Analytics also included.
  fastify.get<{
    Querystring: Static<typeof guestInvitationApiQuerySchema>;
  }>(
    '/',
    {
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Get the list of guest user invitations for the tenant',
        description:
          "Retrieve a paginated list of guest user invitations associated with the authenticated user's tenant. Supports filtering, sorting, and searching.",
        querystring: guestInvitationApiQuerySchema,
        response: {
          200: guestInvitationApiResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'guest-invitation:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { principal } = req;
      const { tenantId } = principal;
      const queryParams = req.query;

      const queryBuilder = new QueryBuilder({
        allowedSortFields: ['email', 'createdAt', 'linkExpiresAt', 'accountExpiresAt', 'acceptedAt'],
        allowedFilterFields: ['status', 'roleIds', 'groupIds', 'email'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });

      const processedQuery = queryBuilder.addRequiredField('tenantId', tenantId.attributes.value).build(queryParams);

      const serviceQuery: GuestInvitationServiceQuery = {
        tenantId: tenantId.attributes.value,
        pagination: processedQuery.pagination,
        filters: processedQuery.filters,
        ...(queryParams.search != null && { search: queryParams.search }),
      };

      if (processedQuery.sort) {
        serviceQuery.sort = {
          field: processedQuery.sort.field as
            | 'email'
            | 'createdAt'
            | 'linkExpiresAt'
            | 'accountExpiresAt'
            | 'acceptedAt',
          direction: processedQuery.sort.direction,
        };
      }

      const result = await invitationService.getGuestInvitations(serviceQuery);

      const transformedResult = transformGuestInvitationListToDTO(result);

      return reply.status(200).send(transformedResult);
    },
  );

  // A public route to get the basic details of the guest invitation by token
  fastify.get<{
    Params: { token: string };
    Reply: { token: string; email: string; agency: string };
  }>(
    '/token/:token',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Get guest invitation details by token',
        description:
          'Retrieve the details of a guest invitation using its unique token. This endpoint is unauthenticated and can be accessed without user credentials.',
        params: Type.Object({
          token: Type.String(),
        }),
        response: {
          200: Type.Object({
            agency: Type.String(),
            email: Type.String({ format: 'email' }),
            token: Type.String(),
          }),
          400: errorResponseSchemas[400],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (req, reply) => {
      const { token } = req.params;

      const invitation = await invitationService.getGuestInvitationByToken(token);

      if (invitation === null) {
        throw new NotFoundError('The invitation link you clicked is not valid or has been corrupted.');
      }

      return reply.status(200).send(invitation);
    },
  );

  // Create a route to create a guest user account using a valid invitation token
  fastify.post<{
    Params: { token: string };
    Body: CreateGuestUserDTO;
    Reply: { message: string };
  }>(
    '/token/:token/signup',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Accept a guest invitation and create a guest user account',
        description:
          'Accept a guest invitation using its unique token and create a guest user account. This endpoint is unauthenticated and can be accessed without user credentials.',
        params: Type.Object({
          token: Type.String(),
        }),
        body: guestUserSignupSchema,
        response: {
          201: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const { token } = req.params;
      const payload = req.body;

      if (payload.password !== payload.confirmPassword) {
        throw new BadValueError('Password mismatch');
      }

      await invitationService.acceptGuestInvitation(token, payload);

      return reply.status(201).send({ message: 'Guest user account created successfully' });
    },
  );

  // Get guest invitation by its ID
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof guestInvitationDetailsResponseSchema>;
  }>(
    '/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get a guest user invitation by ID',
        description:
          'Retrieve a specific guest user invitation using its unique ID. This endpoint returns detailed information about the guest invitation, including its status, expiration dates, and associated roles and groups.',
        tags: ['Guest Invitations'],
        headers: tenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: guestInvitationDetailsResponseSchema,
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
              action: 'guest-invitation:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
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
      const invitation = await invitationService.getGuestInvitationById(new UUID(id), principal, resolvedTenantId);
      if (invitation === null) {
        throw new NotFoundError('Guest Invitation not found');
      }
      return reply.status(200).send(transformGuestInvitationToDetailsDTO(invitation));
    },
  );

  // Revoke guest invitations at bulk
  fastify.post<{
    Body: { invitationIds: string[] };
    Reply: Static<typeof guestInvitationDetailsResponseSchema>[];
  }>(
    '/revoke',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Revoke multiple guest user invitations',
        description:
          'Revoke multiple guest user invitations by providing their IDs. Revoked invitations can no longer be used to register as guest users.',
        headers: tenantHeaderSchema,
        body: Type.Object({
          invitationIds: Type.Array(Type.String({ format: 'uuid' }), {
            minItems: 1,
            maxItems: 100,
            uniqueItems: true,
          }),
        }),
        response: {
          200: Type.Array(guestInvitationDetailsResponseSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'guest-invitation:revoke',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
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
      const result = await invitationService.revokeGuestInvitation(
        invitationIds.map((id: string) => new UUID(id)),
        principal,
        resolvedTenantId,
      );
      const response = result.map(data => transformGuestInvitationToDetailsDTO(data));
      return reply.status(200).send(response);
    },
  );

  // Route to extend expiry of guest invitation link
  fastify.patch<{
    Body: Static<typeof extendExpirySchema>;
    Reply: { message: string };
  }>(
    '/extend-expiry',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Extend expiry of a guest user invitation link',
        description: 'Extend the expiry date of a guest user invitation link.',
        headers: tenantHeaderSchema,
        body: extendExpirySchema,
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
              action: 'guest-invitation:update',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { invitationIds, newExpiry } = req.body;
      const { principal, resolvedTenantId } = req;

      await invitationService.extendGuestInvitationExpiry(
        invitationIds.map(id => new UUID(id)),
        new Date(newExpiry),
        principal,
        resolvedTenantId,
      );

      return reply.status(200).send({ message: 'Expiry extended successfully' });
    },
  );

  // Route to delete guest invitations
  fastify.delete<{
    Body: { invitationIds: string[] };
    Reply: { message: string };
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Delete guest user invitations',
        description:
          'Delete specific guest user invitations by their IDs. This action deletes the invitations and prevents the associated emails from being used to register as guest users.',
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
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'guest-invitation:delete',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { invitationIds } = req.body;
      const { principal, resolvedTenantId } = req;

      await invitationService.deleteGuestInvitations(
        invitationIds.map(id => new UUID(id)),
        principal,
        resolvedTenantId,
      );

      return reply.status(200).send({ message: `Guest invitation(s) deleted successfully` });
    },
  );

  fastify.get<{
    Querystring: {};
    Reply: Static<typeof exportGuestInvitationResponseSchema>;
  }>(
    '/export',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Export guest user invitations',
        description:
          'Export necessary details of guest user invitations for the tenant associated with the authenticated user. The exported data includes email addresses, expiration dates, acceptance status, and associated roles and groups.',
        headers: tenantHeaderSchema,
        response: {
          200: exportGuestInvitationResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'guest-invitation:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'guest-invitation', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { principal, resolvedTenantId } = req;

      const response = await invitationService.exportGuestInvitations(resolvedTenantId, principal);

      // Convert domain export items to DTOs that match the schema
      const formattedResponse = response.map(item => transformGuestInvitationExportToDTO(item));

      return reply.status(200).send(formattedResponse);
    },
  );

  // A public route to verify guest user email address using the token sent to their email address
  fastify.get<{
    Querystring: { token: string };
    Reply: { valid: boolean; message: string };
  }>(
    '/verify-email',
    {
      schema: {
        tags: ['Guest Invitations'],
        summary: 'Verify guest user email address using the token',
        description:
          'Verify the validity of a guest user invitation token. This endpoint checks if the token is valid, not expired, and corresponds to an existing invitation.',
        querystring: Type.Object({
          token: Type.String(),
        }),
        response: {
          200: Type.Object({
            valid: Type.Boolean(),
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
        },
      },
      // No authentication required for this route
      config: {
        auth: { allowAnonymous: true },
      },
    },
    async (req, reply) => {
      const { token } = req.query;

      const isValid = await invitationService.verifyGuestInvitationToken(token);

      if (isValid) {
        return reply.status(200).send({ valid: true, message: 'Email verification successful.' });
      } else {
        return reply.status(200).send({
          valid: false,
          message: 'The invitation token is invalid or has been corrupted.',
        });
      }
    },
  );
};

export default guestInvitationRoutes;
