import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { getAuthenticatedUser, errorResponseSchemas, createEntitySchema } from '@intterra/http';
import type { User } from '@domain/entities';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

//=== SCHEMAS ===
export const createUserSchema = Type.Object({
  firstName: Type.String(),
  middleName: Type.Optional(Type.String()),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  password: Type.Optional(Type.String({ minLength: 8 })), // optional: enforce tenant password policy
  tenantId: Type.String({ format: 'uuid' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  // Accept an array of tenant IDs or the literal 'ALL'
  tenantIds: Type.Union([Type.Array(Type.String({ format: 'uuid' })), Type.Literal('ALL')]),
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

const tenantSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  email: Type.Union([Type.String(), Type.Null()]),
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
  tenants: Type.Array(tenantSchema),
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
// Small helper to trim strings and return undefined if empty

function reconstructStaff(user: User): {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    authId: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    email: string;
    username: string;
    phoneNumber?: string;
    isActive: boolean;
    tenantId: string;
  };
  roles: Array<{ id: string; name: string; description: string | null }>;
  tenants: Array<{ id: string; name: string; email: string | null }>;
} {
  const attributes = {
    authId: user.attributes.authId.attributes.value,
    firstName: user.attributes.firstName,
    middleName: user.attributes.middleName ?? null,
    lastName: user.attributes.lastName,
    email: user.attributes.email,
    username: user.attributes.username,
    isActive: user.attributes.isActive ?? false,
    tenantId: user.attributes.tenantId.attributes.value,
  } as {
    authId: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    email: string;
    username: string;
    phoneNumber?: string;
    isActive: boolean;
    tenantId: string;
  };

  if (user.attributes.phoneNumber != null) {
    attributes.phoneNumber = user.attributes.phoneNumber;
  }

  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    updatedBy: user.updatedBy.attributes.value,
    attributes,
    roles: user.roles.map(role => ({
      id: role.id.attributes.value,
      name: role.attributes.name,
      description: role.attributes.description ?? null,
    })),
    // Tenants are not loaded here; return empty list for now.
    tenants: [] as Array<{ id: string; name: string; email: string | null }>,
  };
}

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

      // Ensure required password is present for downstream service; generate a strong temp one if missing
      const { tenantId, roleIds, tenantIds } = payload;
      const authId = entraLookup.id;
      // Ensure names are present in Entra profile (no fallback to payload names)
      const missingName =
        entraLookup.firstname == null ||
        entraLookup.firstname.trim() === '' ||
        entraLookup.lastname == null ||
        entraLookup.lastname.trim() === '';
      if (missingName) {
        throw new NotFoundError('User missing first or last name in Microsoft Entra ID');
      }
      const firstName = entraLookup.firstname!;
      const lastName = entraLookup.lastname!;
      const user = await staffService.createStaff({
        firstName,
        lastName,
        email: payload.email,
        authId,
        tenantId: new UUID(tenantId),
        createdBy: userPayload.userId.attributes.value,
        updatedBy: userPayload.userId.attributes.value,
        isActive: true,
        ...(Array.isArray(roleIds) ? { roleIds: roleIds.map(id => new UUID(id)) } : {}),
        tenantIds: tenantIds === 'ALL' ? 'ALL' : tenantIds.map(id => new UUID(id)),
      });

      return reply.status(201).send(reconstructStaff(user));
    },
  );
};

export default staffRoutes;
