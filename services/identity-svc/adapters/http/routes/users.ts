import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getAuthenticatedUser, errorResponseSchemas, createEntitySchema } from '@intterra/http';
import { transformUserToDTO } from '@app/dtos';
import type { UserListQuery } from '@domain/interfaces/user-service';
import { NotFoundError } from '@intterra/errors';


// === SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.String(),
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
  phoneNumber: Type.String(),
  isActive: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});

const baseUserSchema = createEntitySchema(userAttributes);
const userSchema = Type.Object({
  ...baseUserSchema.properties,
  roles: Type.Array(roleSchema),
  groups: Type.Array(groupSchema)
});

// User list query schemas
const userListQuerySchema = Type.Object({
  // Pagination
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),

  // Sorting
  sortBy: Type.Optional(Type.Union([
    Type.Literal('username'),
    Type.Literal('firstName'),
    Type.Literal('lastName'),
    Type.Literal('email'),
    Type.Literal('createdAt'),
    Type.Literal('isActive')
  ])),
  sortDir: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),

  // Filters
  status: Type.Optional(Type.Array(Type.Union([
    Type.Literal('active'),
    Type.Literal('suspended'),
    Type.Literal('disabled')
  ]))),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),

  // Search
  search: Type.Optional(Type.String({ minLength: 1 }))
});

// User list item schema (for response)
const userListItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  username: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  status: Type.Union([
    Type.Literal('active'),
    Type.Literal('suspended'),
    Type.Literal('disabled')
  ]),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  roles: Type.Array(Type.Object({
    id: Type.String({ format: 'uuid' }),
    name: Type.String(),
    description: Type.Union([Type.String(), Type.Null()]),
    source: Type.Union([Type.Literal('direct'), Type.Literal('group')]),
    groupName: Type.Optional(Type.String())
  })),
  groups: Type.Array(Type.Object({
    id: Type.String({ format: 'uuid' }),
    name: Type.String(),
    description: Type.Union([Type.String(), Type.Null()])
  }))
});

// User list response schema
const userListResponseSchema = Type.Object({
  users: Type.Array(userListItemSchema),
  pagination: Type.Object({
    total: Type.Integer({ minimum: 0 }),
    page: Type.Integer({ minimum: 1 }),
    limit: Type.Integer({ minimum: 1 }),
    totalPages: Type.Integer({ minimum: 0 }),
    hasNext: Type.Boolean(),
    hasPrevious: Type.Boolean()
  })
});

//*****************************Routes start from here************ */
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>('/', {
    schema: {
      body: createUserSchema,
      response: {
        201: userSchema,
        400: errorResponseSchemas[400],
        404: errorResponseSchemas[404],
        409: errorResponseSchemas[409]
      },
    },
  }, async (req, reply) => {
    const payload = req.body;

    const userPayload = getAuthenticatedUser(req);

    const user = await userService.createUser({
      ...payload,
      authId: new UUID().attributes.value,
      createdBy: userPayload.userId,
      updatedBy: userPayload.userId,
      isActive: true
    });

    return reply.status(201).send(transformUserToDTO(user));
  });


  // === Get User List ===
  fastify.get<{
    Querystring: Static<typeof userListQuerySchema>;
    Params: { tenantId: string };
  }>('/:tenantId/list', {
    schema: {
      params: Type.Object({
        tenantId: Type.String({ format: 'uuid' })
      }),
      querystring: userListQuerySchema,
      response: {
        200: userListResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403]
      }
    }
  }, async (req, reply) => {
    const { tenantId } = req.params;
    const queryParams = req.query;

    // Build query object
    const query: UserListQuery = {
      tenantId,
      pagination: {
        page: queryParams.page ?? 1,
        limit: queryParams.limit ?? 20
      },
      filters: {}
    };

    // Add sorting if specified
    if (queryParams.sortBy) {
      query.sort = {
        field: queryParams.sortBy,
        direction: queryParams.sortDir ?? 'asc'
      };
    }

    // Add filters
    if (queryParams.status && queryParams.status.length > 0) {
      query.filters!.status = queryParams.status;
    }

    if (queryParams.roleIds && queryParams.roleIds.length > 0) {
      query.filters!.roleIds = queryParams.roleIds;
    }

    if (queryParams.groupIds && queryParams.groupIds.length > 0) {
      query.filters!.groupIds = queryParams.groupIds;
    }

    // if (queryParams.search !== null || queryParams.search !== '', queryParams.search !== undefined) {
    //   query.filters!.search = queryParams.search.trim();
    // }
    if (queryParams.search !== undefined && queryParams.search !== null && queryParams.search.trim() !== '') {
      query.filters!.search = queryParams.search.trim();
    }
    // Get user list from service
    const result = await userService.getUserList(query);

    // Transform dates to ISO strings for response
    const transformedResult = {
      ...result,
      users: result.users.map(user => ({
        ...user,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString()
      }))
    };

    return reply.status(200).send(transformedResult);
  });


  // get user profile by id
  fastify.get<{
    Params: { id: string };
    Reply: Static<typeof userSchema>;
  }>('/:id/profile', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' })
      }),
      response: {
        200: userSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404]
      }
    }
  }, async (req, reply) => {
    const { id } = req.params;
    const user = await userService.getUserById(id);
    if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
    return reply.status(200).send(transformUserToDTO(user));
  });


  // update user profile wirl role and groups
  fastify.put<{
    Params: { id: string };
    Body: Static<typeof updateUserSchema>;
    Reply: Static<typeof userSchema>;
  }>('/:id/profile', {
    schema: {
      params: Type.Object({
        id: Type.String({ format: 'uuid' })
      }),
      body: updateUserSchema,
      response: {
        200: userSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404]
      }
    }
  }, async (req, reply) => {
    const { id } = req.params;
    const userPayload = getAuthenticatedUser(req);
    const payload = req.body;
    const user = await userService.updateUser(id, {
      ...payload,
      updatedBy: userPayload.userId
    });
    if (user === null) throw new NotFoundError(`User with ID ${id} not found`);
    return reply.status(200).send(transformUserToDTO(user));
  });

};


export default userRoutes;