import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/auth-middleware';
import { CommonError } from '@intterra/errors';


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


// const updateTenantSchema = Type.Partial(createTenantSchema);


// === ROUTES ===
const userRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { userService } = fastify.diContainer;

  fastify.post<{
    Body: Static<typeof createUserSchema>;
  }>('/', {
    schema: {
      body: createUserSchema,
      response: {
        201: Type.Object({
          id: Type.String(),
          email: Type.String(),
          username: Type.String(),
          firstName: Type.String(),
          lastName: Type.String(),
        }),
      },
    },
  }, async (req, reply) => {
    const {
      ...rest
    } = req.body;

    const userPayload = getAuthenticatedUser(req);

    if (typeof userPayload.userId?.attributes.value !== 'string') {
      throw new CommonError(`UserId not found`, 404);
    }

    const userData = await userService.createUserWithRolesAndGroups({
      ...rest,
      authId: '',
      createdBy: userPayload.userId?.attributes.value
    });

    return reply.status(201).send({
      id: userData.id.attributes.value,
      email: userData.email,
      username: userData.username,
      firstName: userData.firstName,
      lastName: userData.lastName,
    });
  });
};


export default userRoutes;