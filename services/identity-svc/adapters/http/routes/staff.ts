import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import {
  getAuthenticatedUser,
  errorResponseSchemas,
  createEntitySchema,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
  describeResource,
} from '@intterra/http';
import { transformStaffToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal, Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

//=== SCHEMAS ===
export const createStaffSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  tenantIds: Type.Optional(
    Type.Union([Type.Array(Type.String({ format: 'uuid' })), Type.Literal('ALL')]),
  ),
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
// Small helper removed; using centralized DTO transformer instead

//*****************************Routes start from here************ */
const staffRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // const { entraUserService, staffService } = fastify.diContainer;
  const { staffService } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createStaffSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Add a new staff user',
        tags: ['add-staff-user'],
        headers: tenantHeaderSchema,
        body: createStaffSchema,
        response: {
          201: userSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'create-staff:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;

      const userPayload = getAuthenticatedUser(req);
      const { principal, resolvedTenantId } = req;
      const user = await staffService.createStaff(
        {
          tenantId: resolvedTenantId,
          email: payload.email,
          createdBy: new UUID(userPayload.userId.attributes.value),
          updatedBy: new UUID(userPayload.userId.attributes.value),
          ...(payload.roleIds !== undefined
            ? { roleIds: payload.roleIds.map(id => new UUID(id)) }
            : {}),
          ...(payload.tenantIds === 'ALL'
            ? { tenantIds: 'ALL' as const }
            : payload.tenantIds !== undefined
              ? { tenantIds: payload.tenantIds.map(id => new UUID(id)) }
              : {}),
        },
        principal as Principal,
      );

      return reply.status(201).send(transformStaffToDTO(user));
    },
  );
};

export default staffRoutes;
