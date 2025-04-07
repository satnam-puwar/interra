import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { NotFoundError } from '@intterra/errors';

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

const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Get the user service instance from DI container
  const { userService } = fastify.diContainer;

  // GET /users - Retrieve all users.
  fastify.get(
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
      return users;
    }
  );

  // POST /users - Create a new user.
  fastify.post<{ Body: Static<typeof createUserBody> }>(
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
      return newUser;
    }
  );

  // GET /users/:id - Retrieve a user by their ID.
  fastify.get<{ Params: Static<typeof getUserByIdParams> }>(
    '/:id',
    {
      schema: {
        params: getUserByIdParams,
        response: {
          200: userSchema,
        },
        tags: ['Users'],
        summary: 'Retrieve a user by ID'
      }
    },
    async (request, reply) => {
      const { id } = request.params;
      const user = await userService.getUserById(id);

      if (user === null) return reply.code(404).send({ message: 'User not found' });

      return user;
    }
  );

  // PUT /users/:id - Update a user (complete replacement).
  fastify.put<{
    Params: Static<typeof getUserByIdParams>,
    Body: Static<typeof updateUserBody>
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
    async (request, reply) => {
      const { id } = request.params;
      const payload = request.body;

      try {
        const updatedUser = await userService.updateUser(id, payload);
        return updatedUser;
      } catch (error) {
        if (error instanceof NotFoundError) {
          return reply.code(404).send({ error: error.message });
        }
        throw error;
      }
    }
  );

  // PATCH /users/:id - Partially update a user.
  fastify.patch<{
    Params: Static<typeof getUserByIdParams>,
    Body: Static<typeof patchUserBody>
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
    async (request, reply) => {
      const { id } = request.params;
      const payload = request.body;

      try {
        const patchedUser = await userService.updateUser(id, payload);
        return patchedUser;
      } catch (error) {
        if (error instanceof NotFoundError) {
          return reply.code(404).send({ error: error.message });
        }
        throw error;
      }
    }
  );

  // DELETE /users/:id - Delete a user.
  fastify.delete<{ Params: Static<typeof getUserByIdParams> }>(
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

      try {
        await userService.deleteUser(id);
        return reply.code(204).send();
      } catch (error) {
        if (error instanceof NotFoundError) {
          return reply.code(404).send({ error: error.message });
        }
        throw error;
      }
    }
  );
};

export default userRoutes;
