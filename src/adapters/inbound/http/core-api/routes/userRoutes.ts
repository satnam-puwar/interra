import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { UserService } from '@intterra/application/services'; // Import the user service
import { MockUserRepository } from '@intterra/infrastructure/repositories';

// TODO: This was only to get a working example. DO NOT USE

// Define the User schema.
const userSchema = Type.Object({
  id: Type.String(),
  name: Type.String(),
});

// Define schema for creating a new user.
const createUserBody = Type.Object({
  name: Type.String(),
});
type CreateUserBodyType = Static<typeof createUserBody>;

// Schema for GET /users response.
const getUsersSchema = {
  response: {
    200: Type.Array(userSchema),
  },
};

// Schema for POST /users.
const createUserSchema = {
  body: createUserBody,
  response: {
    201: userSchema,
  },
};

// Schema for GET /users/:id.
const getUserByIdSchema = {
  params: Type.Object({
    id: Type.String(),
  }),
  response: {
    200: userSchema,
  },
};

// eslint-disable-next-line @typescript-eslint/require-await
const userRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // Get the user service instance
  const userService = new UserService(new MockUserRepository());

  // GET /users - Retrieve all users.
  fastify.get(
    '/',
    { schema: getUsersSchema },
    async () => {
      const users = await userService.getAllUsers();

      return users;
    }
  );

  // POST /users - Create a new user.
  fastify.post(
    '/',
    { schema: createUserSchema },
    async (request, reply) => {
      const payload = request.body as CreateUserBodyType;
      const newUser = await userService.createUser({ ...payload, id: crypto.randomUUID() });
      reply.code(201);
      return newUser;
    }
  );

  // GET /users/:id - Retrieve a user by their ID.
  fastify.get(
    '/:id',
    { schema: getUserByIdSchema },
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
