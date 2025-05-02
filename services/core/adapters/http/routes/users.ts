import type { UserDTO } from '@app/dtos';
import type { User } from '@domain/entities';
import { NotFoundError } from '@intterra/errors';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the User schema.
const userSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  email: Type.String({ format: 'email' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

// Define schema for creating a new user.
const createUserBody = Type.Object({
  email: Type.String({ format: 'email' }),
});

// Define schema for updating a user (full replacement).
const updateUserBody = Type.Object({
  email: Type.String({ format: 'email' }),
});

// Define schema for patching a user (partial update).
const patchUserBody = Type.Object({
  email: Type.Optional(Type.String({ format: 'email' })),
});

const getUserByIdParams = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

const toUserDto = (user: User): UserDTO => ({
  id: user.id.attributes.value,
  email: user.email,
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
});

const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Get the user service instance from DI container
  const { userService } = fastify.diContainer;

  // GET /users - Retrieve all users.
  fastify.get<{
    Reply: Static<ReturnType<typeof Type.Array<typeof userSchema>>>
  }>(
    '/',
    {
      schema: {
        response: {
          200: Type.Array(userSchema),
        },
        tags: ['Users'],
        summary: 'Retrieve all users'
      }
    },
    async () => {
      const users = await userService.getAllUsers();
      return users.map(toUserDto);
    }
  );

  // POST /users - Create a new user.
  fastify.post<{
    Body: Static<typeof createUserBody>
    Reply: Static<typeof userSchema>
  }>(
    '/',
    {
      schema: {
        body: createUserBody,
        response: {
          201: userSchema,
        },
        tags: ['Users'],
        summary: 'Create a new user'
      }
    },
    async (request, reply) => {
      const payload = request.body;
      const newUser = await userService.createUser(payload);
      reply.code(201);
      return toUserDto(newUser);
    }
  );

  // GET /users/:id - Retrieve a user by their ID.
  fastify.get<{
    Params: Static<typeof getUserByIdParams>
    Reply: Static<typeof userSchema>
  }>(
    '/:id',
    {
      schema: {
        params: getUserByIdParams,
        response: {
          200: userSchema,
          404: Type.Object({ message: Type.String() }),
        },
        tags: ['Users'],
        summary: 'Retrieve a user by ID'
      }
    },
    async (request) => {
      const { id } = request.params;
      const user = await userService.getUserById(id);

      if (user === null) throw new NotFoundError(`User with ID ${id} not found`);

      return toUserDto(user);
    }
  );

  // PUT /users/:id - Update a user (complete replacement).
  fastify.put<{
    Params: Static<typeof getUserByIdParams>
    Body: Static<typeof updateUserBody>
    Reply: Static<typeof userSchema>
  }>(
    '/:id',
    {
      schema: {
        params: getUserByIdParams,
        body: updateUserBody,
        response: {
          200: userSchema,
        },
        tags: ['Users'],
        summary: 'Update a user (complete replacement)'
      }
    },
    async (request) => {
      const { id } = request.params;
      const payload = request.body;

      // Let the error handler handle any errors
      const updatedUser = await userService.upsertUser(id, payload);
      return toUserDto(updatedUser);
    }
  );

  // PATCH /users/:id - Partially update a user.
  fastify.patch<{
    Params: Static<typeof getUserByIdParams>
    Body: Static<typeof patchUserBody>
    Reply: Static<typeof userSchema>
  }>(
    '/:id',
    {
      schema: {
        params: getUserByIdParams,
        body: patchUserBody,
        response: {
          200: userSchema,
        },
        tags: ['Users'],
        summary: 'Partially update a user'
      }
    },
    async (request) => {
      const { id } = request.params;
      const payload = request.body;

      // Let the error handler handle any errors
      const patchedUser = await userService.updateUser(id, payload);
      return toUserDto(patchedUser);
    }
  );

  // DELETE /users/:id - Delete a user.
  fastify.delete<{
    Params: Static<typeof getUserByIdParams>
  }>(
    '/:id',
    {
      schema: {
        params: getUserByIdParams,
        response: {
          204: Type.Null(),
        },
        tags: ['Users'],
        summary: 'Delete a user'
      }
    },
    async (request, reply) => {
      const { id } = request.params;

      await userService.deleteUser(id);
      return reply.code(204).send();
    }
  );
};

export default userRoutes;
