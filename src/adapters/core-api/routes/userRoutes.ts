import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UserService } from '@intterra/application/services';
import type { Static } from '@sinclair/typebox';
import { UUID } from '@intterra/domain/value-objects';
import { PgUserRepo } from '@intterra/infrastructure/repositories/users/pg-user-repo';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { CoreDB } from '@intterra/infrastructure/database/core/database';

// Define the User schema.
const userSchema = Type.Object({
  id: Type.String(),
  email: Type.String({ format: 'email' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

// Define schema for creating a new user.
const createUserBody = Type.Object({
  email: Type.String({ format: 'email' }),
});

const getUserByIdParams = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Get the user service instance
  const userService = new UserService(new PgUserRepo(
    new Kysely<CoreDB>({
      dialect: new PostgresDialect({
        pool: new pg.Pool({
          database: 'core',
          user: 'local-admin',
          password: 'local-dev',
          host: 'localhost',
          port: 5432,
        }),
      }),
      plugins: [
        new CamelCasePlugin()
      ],
    })
  ));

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
      const newUser = await userService.createUser(payload);
      reply.code(201);
      return newUser;
    }
  );

  // GET /users/:id - Retrieve a user by their ID.
  fastify.get(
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
    async (request: FastifyRequest<{ Params: Static<typeof getUserByIdParams> }>) => {
      const { id } = request.params;
      const user = await userService.getUserById(new UUID(id));
      return user;
    }
  );
};

export default userRoutes;
