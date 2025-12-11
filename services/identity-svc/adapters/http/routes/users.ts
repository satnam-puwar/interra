import { transformUserListToDTO, transformUserToDTO } from '@app/dtos';
import type { UserListQuery, UserListSort } from '@domain/interfaces/user-service';
import {
  createEntitySchema,
  describeResource,
  errorResponseSchemas,
  getAuthenticatedUser,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { NotFoundError, BadValueError } from '@intterra/errors';
import { QueryBuilder } from '@intterra/http/filters/filter';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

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
    Type.Array(Type.Union([Type.Literal('active'), Type.Literal('suspended'), Type.Literal('disabled')])),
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
    status: Type.Union([Type.Literal('active'), Type.Literal('suspended'), Type.Literal('disabled')]),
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

// Unlock account response schema
const unlockAccountResponseSchema = Type.Object({
  isLocked: Type.Boolean(),
  message: Type.String(),
});

//*****************************Routes start from here************ */
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService, externalAuthRepo, passwordValidationService } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      schema: {
        summary: 'Create user',
        description: 'Create a new user within the current tenant.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        tenantId: new UUID(payload.tenantId),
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
        summary: 'List users',
        description: 'List users for the current tenant with pagination, sorting, and filters.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        allowedSortFields: ['username', 'firstName', 'lastName', 'email', 'createdAt', 'updatedAt', 'isActive'],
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
        summary: 'Get user by ID',
        description: 'Retrieve a single user by ID.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        summary: 'Update user',
        description: 'Update user details, roles, and groups.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        summary: 'Deactivate user',
        description: 'Set user status to inactive.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        summary: 'Activate user',
        description: 'Set user status to active.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
        summary: 'Delete user',
        description: 'Delete a user by ID.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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

  // change user password
  fastify.post(
    '/me/change-password',
    {
      schema: {
        summary: 'Change my password',
        description: 'Change password for the authenticated user.',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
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
      if (currentPassword === undefined || newPassword === undefined || confirmNewPassword === undefined) {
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

      // // Validate new password against tenant's password policy
      await passwordValidationService.validatePasswordOrThrow(newPassword, internalUser.attributes.tenantId);

      await externalAuthRepo.changeUserPassword({
        authId: internalUser.attributes.authId,
        loginId: internalUser.attributes.email,
        currentPassword,
        newPassword,
      });

      return reply.status(200).send({
        message: 'Password updated successfully.',
      });
    },
  );

  // Admin initiates password reset on behalf of a user
  fastify.post<{
    Params: { id: string };
  }>(
    '/:id/reset-password',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users', 'Admin'],
        summary: 'Admin initiates password reset for a user',
        description:
          "Allows User Managers/Administrators to trigger password reset on behalf of users. Sends password reset instructions to the user's email.",
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: Type.Object({
            message: Type.String(),
          }),
          400: errorResponseSchemas[400],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'reset-password:read',
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'reset-password', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const { principal } = req;

      await userService.adminInitiatePasswordReset(new UUID(id), principal);

      return reply.status(200).send({
        message: 'Password reset instructions have been sent to the user.',
      });
    },
  );

  // Extend account expiry of users at once
  fastify.patch<{
    Body: {
      userIds: string[];
      newExpiryDate: Date;
    };
    Reply: { message: string };
  }>(
    '/extend-account-expiry',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
        body: Type.Object({
          userIds: Type.Array(Type.String({ format: 'uuid' }), { minItems: 1, uniqueItems: true }),
          newExpiryDate: Type.String({ format: 'date-time', examples: ['2024-12-31T23:59:59Z'] }),
        }),
        headers: tenantHeaderSchema,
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
      const { userIds, newExpiryDate } = req.body;
      const { principal, resolvedTenantId } = req;
      await userService.extendAccountExpiry(
        userIds.map(id => new UUID(id)),
        new Date(newExpiryDate),
        principal,
        resolvedTenantId,
      );
      return reply.status(200).send({ message: 'Account expiry extended successfully.' });
    },
  );

  // === Unlock Account ===
  fastify.post<{
    Params: { id: string };
    Reply: Static<typeof unlockAccountResponseSchema>;
  }>(
    '/:id/unlock-account',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Unlock User Account',
        description: 'Unlock user account',
        tags: ['Users', 'Admin'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: unlockAccountResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          500: errorResponseSchemas[500],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'user:unlock',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'user', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      const { id } = request.params;
      const result = await userService.unlockAccount(principal, {
        tenantId: resolvedTenantId,
        userId: new UUID(id),
      });
      return reply.code(200).send(result);
    },
  );
};
export default userRoutes;
