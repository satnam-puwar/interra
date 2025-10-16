import { transformUserListToDTO, transformUserToDTO } from '@app/dtos';
import {
  transformInvitationToDTO,
  transformGuestInvitationResponseToDTO,
  transformGuestInvitationListToDTO,
  transformUserInvitationListToDTO,
  transformIntoInvitationDetailsDTO,
  transformGuestInvitationToDetailsDTO,
} from '@app/dtos/invitation';
import type { GuestInvitationServiceQuery } from '@domain/interfaces/invitation-service';
import type { UserListQuery, UserListSort } from '@domain/interfaces/user-service';
import {
  createEntitySchema,
  describeResource,
  errorResponseSchemas,
  getAuthenticatedUser,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import { NotFoundError, BadValueError, IncorrectCurrentPasswordError } from '@intterra/errors';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UserInvitationRepoQuery } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { CreateGuestUserDTO } from '@app/dtos';

// === SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  password: Type.String({ minLength: 8 }), // optional: enforce tenant password policy
  tenantId: Type.String({ format: 'uuid' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

export const updateUserSchema = Type.Object({
  firstName: Type.Optional(Type.String()),
  middleName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  lastName: Type.Optional(Type.String()),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean()),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

const roleSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

const groupSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

const userAttributes = Type.Object({
  authId: Type.String({ format: 'uuid' }),
  firstName: Type.String(),
  middleName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});

const baseUserSchema = createEntitySchema(userAttributes);
const userSchema = Type.Object({
  ...baseUserSchema.properties,
  roles: Type.Array(roleSchema),
  groups: Type.Array(groupSchema),
});

// Change password schema & validation (self-service)
const changePasswordBodySchema = Type.Object({
  currentPassword: Type.String({ minLength: 1 }),
  newPassword: Type.String({ minLength: 8 }),
  confirmNewPassword: Type.String({ minLength: 8 }),
});

// User list query schemas
const userListQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),

  // Sorting
  sortBy: Type.Optional(
    Type.Union([
      Type.Literal('username'),
      Type.Literal('firstName'),
      Type.Literal('lastName'),
      Type.Literal('email'),
      Type.Literal('createdAt'),
      Type.Literal('updatedAt'),
      Type.Literal('isActive'),
    ]),
  ),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(
    Type.Array(
      Type.Union([Type.Literal('active'), Type.Literal('suspended'), Type.Literal('disabled')]),
    ),
  ),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),

  // Search
  search: Type.Optional(Type.String({ minLength: 1 })),
  notInGroup: Type.Optional(Type.String({ format: 'uuid' })),
});

// User list item schema (for response)
const userListItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    username: Type.String(),
    firstName: Type.String(),
    lastName: Type.String(),
    email: Type.String({ format: 'email' }),
    status: Type.Union([
      Type.Literal('active'),
      Type.Literal('suspended'),
      Type.Literal('disabled'),
    ]),
    isActive: Type.Boolean(),
    roles: Type.Array(
      Type.Object({
        id: Type.String({ format: 'uuid' }),
        name: Type.String(),
        description: Type.Union([Type.String(), Type.Null()]),
        // source: Type.Union([Type.Literal('direct'), Type.Literal('group')]),
        groupName: Type.Optional(Type.String()),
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

// User list response schema
const userListResponseSchema = Type.Object({
  users: Type.Array(userListItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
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
    purpose: Type.Union([Type.String(), Type.Null()]),
    acceptedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    acceptedUserId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    revokedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    revokedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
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
      Type.Union([
        Type.Literal('pending'),
        Type.Literal('accepted'),
        Type.Literal('revoked'),
        Type.Literal('expired'),
      ]),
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

const userInvitationApiQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),

  // Sorting
  sortBy: Type.Optional(
    Type.Union([Type.Literal('expiresAt'), Type.Literal('createdAt'), Type.Literal('lastUsedAt')]),
  ),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(
    Type.Array(
      Type.Union([Type.Literal('pending'), Type.Literal('revoked'), Type.Literal('expired')]),
    ),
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

//*****************************Routes start from here************ */
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService, invitationService, externalAuthRepo } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      schema: {
        tags: ['Users'],
        body: createUserSchema,
        response: {
          201: userSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;

      const userPayload = getAuthenticatedUser(req);

      const user = await userService.createUser({
        ...payload,
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
        isActive: true,
      });

      return reply.status(201).send(transformUserToDTO(user));
    },
  );

  // === Get User List ===
  fastify.get<{
    Querystring: Static<typeof userListQuerySchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
        querystring: userListQuerySchema,
        response: {
          200: userListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (req, reply) => {
      const { resolvedTenantId } = req;
      const queryParams = req.query;

      const queryBuilder = new QueryBuilder({
        allowedSortFields: [
          'username',
          'firstName',
          'lastName',
          'email',
          'createdAt',
          'updatedAt',
          'isActive',
        ],
        allowedFilterFields: ['status', 'roleIds', 'groupIds', 'notInGroup'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });

      const processedQuery = queryBuilder
        // Ensure filters.tenantId is a string UUID, not a UUID value object
        .addRequiredField('tenantId', resolvedTenantId.attributes.value)
        .build(queryParams);

      const query: UserListQuery = {
        tenantId: resolvedTenantId,
        pagination: processedQuery.pagination,
        filters: processedQuery.filters,
      };

      if (processedQuery.sort) {
        query.sort = {
          field: processedQuery.sort.field as UserListSort['field'],
          direction: processedQuery.sort.direction,
        };
      }

      // Get user list from service
      const result = await userService.getUsers(query);

      // Transform to DTO format
      const transformedResult = transformUserListToDTO(result);

      return reply.status(200).send(transformedResult);
    },
  );

  // get user profile by id
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof userSchema>;
  }>(
    '/:id',
    {
      schema: {
        tags: ['Users'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: userSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const user = await userService.getUserById(id);
      if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
      return reply.status(200).send(transformUserToDTO(user));
    },
  );

  // update user profile wirl role and groups
  fastify.put<{
    Params: { id: string };
    Body: Static<typeof updateUserSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/:id',
    {
      schema: {
        tags: ['Users'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        body: updateUserSchema,
        response: {
          200: userSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const userPayload = getAuthenticatedUser(req);
      const payload = req.body;
      const user = await userService.updateUser(id, {
        ...payload,
        updatedBy: userPayload.userId.attributes.value,
      });
      if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
      return reply.status(200).send(transformUserToDTO(user));
    },
  );

  // make user deactive
  fastify.patch<{
    Params: { id: string };
    Reply: Static<typeof userSchema>;
  }>(
    '/:id/deactivate',
    {
      schema: {
        tags: ['Users'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: userSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const userPayload = getAuthenticatedUser(req);
      const status = false;
      const user = await userService.setUserStatus(id, status, userPayload.userId.attributes.value);
      if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
      return reply.status(200).send(transformUserToDTO(user));
    },
  );

  // make user active
  fastify.patch<{
    Params: { id: string };
    Reply: Static<typeof userSchema>;
  }>(
    '/:id/activate',
    {
      schema: {
        tags: ['Users'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: userSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const userPayload = getAuthenticatedUser(req);
      const status = true;
      const user = await userService.setUserStatus(id, status, userPayload.userId.attributes.value);
      if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
      return reply.status(200).send(transformUserToDTO(user));
    },
  );

  // delete user by id
  fastify.delete<{
    Params: { id: string };
    Reply: { message: string };
  }>(
    '/:id',
    {
      schema: {
        tags: ['Users'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: Type.Object({ message: Type.String() }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const userPayload = getAuthenticatedUser(req);
      await userService.deleteUser(new UUID(id), userPayload.userId);
      return reply.status(200).send({ message: `User with ID ${id} deleted successfully` });
    },
  );

  // create invitation link
  fastify.post<{
    Body: Static<typeof createInvitationSchema>;
    Reply: Static<typeof invitationResponseSchema>;
  }>(
    '/invitations',
    {
      schema: {
        tags: ['Users'],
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
    },
    async (req, reply) => {
      const payload = req.body;
      const userPayload = getAuthenticatedUser(req);

      const invitationPayload = {
        tenantId: userPayload.tenantId.attributes.value,
        targetAudience: payload.targetAudience,
        expiresAt: payload.expiresAt,
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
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

  // create invitation links for guest users
  fastify.post<{
    Body: Static<typeof createGuestInvitationSchema>;
    Reply: Static<typeof guestInvitationResponseSchema>;
  }>(
    '/invitations/guests',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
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

      const guestInvitationResponse =
        await invitationService.createGuestInvitations(guestInvitationPayload);

      const responseDTO = transformGuestInvitationResponseToDTO(guestInvitationResponse);

      return reply.status(201).send(responseDTO);
    },
  );

  // Get invitation links for guest users with filtering, sorting, and pagination. Analytics also included.
  fastify.get<{
    Querystring: Static<typeof guestInvitationApiQuerySchema>;
  }>(
    '/invitations/guests',
    {
      schema: {
        tags: ['Users'],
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
              action: 'user:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
        allowedSortFields: [
          'email',
          'createdAt',
          'linkExpiresAt',
          'accountExpiresAt',
          'acceptedAt',
        ],
        allowedFilterFields: ['status', 'roleIds', 'groupIds', 'email'],
        defaultPage: 1,
        defaultLimit: 20,
        maxLimit: 100,
      });

      const processedQuery = queryBuilder
        .addRequiredField('tenantId', tenantId.attributes.value)
        .build(queryParams);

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

  // Get list of links and associated details for normal user invitations with analytics
  fastify.get<{ Querystring: Static<typeof userInvitationApiQuerySchema> }>(
    '/invitations',
    {
      schema: {
        tags: ['Users'],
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
              action: 'user:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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

      const processedQuery = queryBuilder
        .addRequiredField('tenantId', tenantId.attributes.value)
        .build(queryParams);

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
    '/invitations/extend',
    {
      schema: {
        tags: ['Users'],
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
              action: 'user:update',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
      await invitationService.extendInvitationExpiration(
        new Date(newExpiresAt),
        convertedInvitationIds,
        principal,
      );

      // Returning success so that FE can refetch the list to get updated data along with applied filters if any
      return reply.status(200).send({ message: 'Invitation expiration extended successfully' });
    },
  );

  // change user password
  fastify.post(
    '/me/change-password',
    {
      schema: {
        tags: ['Users'],
        body: changePasswordBodySchema,
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const { currentPassword, newPassword, confirmNewPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
        confirmNewPassword: string;
      };
      if (
        currentPassword === undefined ||
        newPassword === undefined ||
        confirmNewPassword === undefined
      ) {
        throw new BadValueError('validation_error: missing_fields');
      }
      if (newPassword !== confirmNewPassword) {
        throw new BadValueError('validation_error: password_mismatch');
      }
      const authUser = getAuthenticatedUser(req);
      const internalUser = await userService.getUserById(authUser.userId.attributes.value);
      if (internalUser == null) {
        throw new BadValueError('validation_error: user_not_found');
      }
      const currentValid = await externalAuthRepo.verifyUserPassword(
        internalUser.attributes.email,
        currentPassword,
      );
      if (!Boolean(currentValid)) {
        throw new IncorrectCurrentPasswordError('incorrect_current_password');
      }

      await externalAuthRepo.changeUserPassword(
        internalUser.attributes.email,
        currentPassword,
        newPassword,
      );

      return reply.status(200).send({
        message: 'Password updated successfully.',
      });
    },
  );
  // Revoke invitation links by their ids
  fastify.post<{
    Body: { invitationIds: string[] };
    Reply: { message: string };
  }>(
    '/invitations/revoke',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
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
              action: 'user:update',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
    '/invitations',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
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
              action: 'user:delete',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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

  // A public route to get the basic details of the guest invitation by token
  fastify.get<{
    Params: { token: string };
    Reply: { token: string; email: string; agency: string };
  }>(
    '/invitations/guests/token/:token',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        tags: ['Users'],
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
        throw new NotFoundError(
          'The invitation link you clicked is not valid or has been corrupted.',
        );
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
    '/invitations/guests/token/:token/signup',
    {
      config: { auth: { allowAnonymous: true } },
      schema: {
        tags: ['Users'],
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

  // Get one invitation by its ID
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof invitationDetailsResponseSchema>;
  }>(
    '/invitations/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get a user invitation by ID',
        description:
          'Retrieve a specific user invitation using its unique ID. This endpoint returns detailed information about the invitation, including its purpose, target audience, expiration date, and associated roles and groups.',
        tags: ['Users'],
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
              action: 'user:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
      const invitation = await invitationService.getInvitationById(
        new UUID(id),
        principal,
        resolvedTenantId,
      );
      if (invitation === null) {
        throw new NotFoundError('Invitation not found');
      }
      return reply.status(200).send(transformIntoInvitationDetailsDTO(invitation));
    },
  );

  // Get guest invitation by its ID
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof guestInvitationDetailsResponseSchema>;
  }>(
    '/invitations/guests/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get a guest user invitation by ID',
        description:
          'Retrieve a specific guest user invitation using its unique ID. This endpoint returns detailed information about the guest invitation, including its status, expiration dates, and associated roles and groups.',
        tags: ['Users'],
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
              action: 'user:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
      const invitation = await invitationService.getGuestInvitationById(
        new UUID(id),
        principal,
        resolvedTenantId,
      );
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
    '/invitations/guests/revoke',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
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
              action: 'user:revokeInvitation',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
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
};

export default userRoutes;
