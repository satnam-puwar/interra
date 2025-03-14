import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UserService } from '@intterra/application/services';
import { MockUserRepository } from '@intterra/infrastructure/repositories';
import type { Static } from '@sinclair/typebox';

// Define the User schema.
const userSchema = Type.Object({
  id: Type.String(),
  name: Type.String(),
});

// Define schema for creating a new user.
const createUserBody = Type.Object({
  name: Type.String(),
});

const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Get the user service instance
  const userService = new UserService(new MockUserRepository());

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
  fastify.post(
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
    async (request: FastifyRequest<{ Body: Static<typeof createUserBody> }>, reply) => {
      const payload = request.body;
      const newUser = await userService.createUser({ ...payload, id: crypto.randomUUID() });
      reply.code(201);
      return newUser;
    }
  );

  // GET /users/:id - Retrieve a user by their ID.
  fastify.get(
    '/:id',
    {
      schema: {
        params: Type.Object({
          id: Type.String(),
        }),
        response: {
          200: userSchema,
        },
        tags: ['Users'],
        summary: 'Retrieve a user by ID'
      }
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const user = await userService.getUserById(id);
        return user;
      } catch {
        reply.code(404);
        return { error: 'User not found' };
      }
    }
  );
};

export default userRoutes;
