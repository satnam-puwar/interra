import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import {
  getAuthenticatedUser,
  errorResponseSchemas,
  createEntitySchema,
  describeResource,
} from '@intterra/http';
import { transformUserToDTO, transformTenantStaffToDTO } from '@app/dtos';
import { NotFoundError } from '@intterra/errors';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type {
  CreateStaffRequest,
  CreateTenantStaffPayload,
} from '@domain/interfaces/staff-service';
import { UUID } from '@intterra/shared-domain/value-objects';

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
  selectAll: Type.Boolean(),
  tenantIds: Type.Array(Type.String({ format: 'uuid' })),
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
        summary: 'Create staff user',
        description: 'Creates a staff user after verifying the user exists in internal IdP.',
        tags: ['Staff'],
        security: [{ bearerAuth: [] }],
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

      const createStaffRequest: CreateStaffRequest = {
        authId,
        tenantId: new UUID(payload.tenantId),
        firstName: payload.firstName,
        password: payload.password,
        lastName: payload.lastName,
        email: payload.email,
        username: payload.username,
        isActive: true,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
      };

      if (Array.isArray(payload.roleIds)) {
        createStaffRequest.roleIds = payload.roleIds.map(id => new UUID(id));
      }
      if (Array.isArray(payload.groupIds)) {
        createStaffRequest.groupIds = payload.groupIds.map(id => new UUID(id));
      }

      if (payload.middleName !== undefined) createStaffRequest.middleName = payload.middleName;
      if (payload.phoneNumber !== undefined) createStaffRequest.phoneNumber = payload.phoneNumber;

      const user = await staffService.createStaff(createStaffRequest);
      return reply.status(201).send(transformUserToDTO(user));
    },
  );

  // assign tenants to staff
  fastify.put<{
    Params: Static<typeof assignTenantParamsSchema>;
    Body: Static<typeof assignTenantSchema>;
    Reply: Static<typeof staffTenantSchema>[];
  }>(
    '/:userId/tenant',
    {
      schema: {
        summary: 'Replace staff tenant assignments',
        description:
          "Replaces the staff user's tenant assignments to exactly match the requested set. If selectAll is true, the user is assigned to all tenants except their default tenant. If selectAll is false or omitted, tenantIds must be a non-empty array and the final assignments will exactly match that set (the default tenant is always excluded). The operation is idempotent and uses a replace semantics (delete those not in the set, then upsert the rest).",
        tags: ['Staff'],
        security: [{ bearerAuth: [] }],
        params: assignTenantParamsSchema,
        body: assignTenantSchema,
        response: {
          200: Type.Array(staffTenantSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenant-staff:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'user', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const {
        principal,
        params: { userId },
        body,
      } = req;

      const payload = {
        userId: new UUID(userId),
        tenantIds: body.tenantIds.map(id => new UUID(id)),
        selectAll: body.selectAll,
      };
      const result = await staffService.assignTenantsToStaff(
        payload as CreateTenantStaffPayload,
        principal,
      );
      return reply.status(200).send(result.map(transformTenantStaffToDTO));
    },
  );
};

export default staffRoutes;
