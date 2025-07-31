import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/auth-middleware';
import { UUID } from '@intterra/shared-domain/value-objects';


// === SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  password: Type.String({ minLength: 8 }), // optional: enforce tenant password policy
  tenantId: Type.String({ format: 'uuid' }),
  createdBy: Type.Optional(Type.String({ format: 'uuid' })),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  groupIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});

const createUserResponseSchema = Type.Object({
  id: Type.String(),
  email: Type.String(),
  username: Type.String(),
  firstName: Type.String(),
  lastName: Type.String(),
});


// === ROUTES ===
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService } = fastify.diContainer;

  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof createUserResponseSchema>;
  }>('/', {
    schema: {
      body: createUserSchema,
      response: {
        201: createUserResponseSchema,
      },
    },
  }, async (req, reply) => {
    const payload = req.body;

    const userPayload = getAuthenticatedUser(req);

    const userData = await userService.createUserWithRolesAndGroups({
      ...payload,
      authId: new UUID().attributes.value,
      createdBy: userPayload.username,
      isActive: true,
      isSystemApplicationUser: false,
    });

    return reply.status(201).send({
      id: userData.id.attributes.value,
      email: userData.attributes.email,
      username: userData.attributes.username,
      firstName: userData.attributes.firstName,
      lastName: userData.attributes.lastName,
    });
  });
};


export default userRoutes;