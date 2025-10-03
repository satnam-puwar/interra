import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { getAuthenticatedUser, errorResponseSchemas, createEntitySchema } from '@intterra/http';
import { transformUserToDTO, transformTenantStaffToDTO } from '@app/dtos';
import { NotFoundError } from '@intterra/errors';

//=== SCHEMAS ===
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
  middleName: Type.Optional(Type.String()),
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

export const assignTenantSchema = Type.Object({
  tenantIds: Type.Array(Type.String({ format: 'uuid' }), { minItems: 1 }),
});

export const assignTenantParamsSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
});

const staffTenantAttributes = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const baseStaffTenantSchema = createEntitySchema(staffTenantAttributes);

export const staffTenantSchema = Type.Object({
  ...baseStaffTenantSchema.properties,
});

//*****************************Routes start from here************ */
const staffRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { entraUserService, staffService } = fastify.diContainer;
  // create user route
  fastify.post<{
    Body: Static<typeof createUserSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      schema: {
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
      // #region Check Email exist in Entra
      const entraLookup = await entraUserService.checkUserExists(payload.email);
      if (
        entraLookup.exists === false ||
        entraLookup.id === null ||
        entraLookup.id === undefined ||
        entraLookup.id.trim() === ''
      ) {
        throw new NotFoundError(
          `User with email ${payload.email} not found in Microsoft Entra ID or missing external ID`,
        );
      }
      const authId = entraLookup.id;
      const user = await staffService.createStaff({
        ...payload,
        authId,
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
        isActive: true,
      });
      return reply.status(201).send(transformUserToDTO(user));
    },
  );

  // assign tenants to staff
  fastify.post<{
    Params: Static<typeof assignTenantParamsSchema>;
    Body: Static<typeof assignTenantSchema>;
    Reply: Static<typeof staffTenantSchema>[];
  }>(
    '/:userId/tenant',
    {
      schema: {
        params: assignTenantParamsSchema,
        body: assignTenantSchema,
        response: {
          200: Type.Array(staffTenantSchema),
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const { userId } = req.params;
      const { tenantIds } = req.body;
      const actor = getAuthenticatedUser(req);
      const result = await staffService.assignTenantsToStaff({
        userId,
        tenantIds,
        actorId: actor.userId.attributes.value,
      });
      return reply.status(200).send(result.map(transformTenantStaffToDTO));
    },
  );
};

export default staffRoutes;
