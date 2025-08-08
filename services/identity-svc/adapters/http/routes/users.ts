import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getAuthenticatedUser, errorResponseSchemas, createEntitySchema } from '@intterra/http';
import { transformUserToDTO } from '@app/dtos';


// === SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  password: Type.String({ minLength: 8 }), // optional: enforce tenant password policy
  tenantId: Type.String({ format: 'uuid' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

const userAttributes = Type.Object({
  authId: Type.String({ format: 'uuid' }),
  firstName: Type.String(),
  middleName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  isActive: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});
const userSchema = createEntitySchema(userAttributes);

// === ROUTES ===
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService } = fastify.diContainer;

  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>('/', {
    schema: {
      body: createUserSchema,
      response: {
        200: userSchema,
        400: errorResponseSchemas[400],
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

    return reply.status(200).send(transformUserToDTO(user));
  });
};


export default userRoutes;